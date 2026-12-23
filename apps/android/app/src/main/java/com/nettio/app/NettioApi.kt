package com.nettio.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class NettioCustomer(val id: String, val fullName: String, val email: String, val city: String, val phone: String?)
data class NettioService(val id: String, val slug: String, val division: String, val nameEn: String, val nameFr: String, val unit: String)
data class NettioArea(val id: String, val city: String, val neighborhood: String)
data class NettioPrice(val slug: String, val nameEn: String, val city: String, val neighborhood: String, val unitPriceXaf: Int, val minFeeXaf: Int, val unit: String)
data class NettioBooking(
    val id: String,
    val reference: String,
    val serviceName: String,
    val status: String,
    val paymentStatus: String,
    val totalXaf: Int,
    val city: String,
    val neighborhood: String,
    val scheduledFor: String?
)
data class NettioEnvironmentReport(
    val id: String,
    val title: String,
    val reportType: String,
    val status: String,
    val description: String,
    val address: String,
    val latitude: Double?,
    val longitude: Double?,
    val city: String,
    val neighborhood: String
)
data class NettioSupportTicket(
    val id: String,
    val reference: String,
    val category: String,
    val subject: String,
    val status: String,
    val updatedAt: String,
    val lastMessage: String
)
data class NettioNotification(
    val id: String,
    val title: String,
    val body: String,
    val eventType: String,
    val createdAt: String,
    val isRead: Boolean
)

data class NettioPartnerProfile(
    val id: String,
    val displayName: String,
    val partnerType: String,
    val verificationStatus: String,
    val operatingStatus: String,
    val acceptingJobs: Boolean,
    val serviceCapacity: Int,
    val activeJobs: Int,
    val completedJobs: Int
)
data class NettioPartnerCapability(
    val id: String,
    val serviceId: String,
    val serviceName: String,
    val pricingMode: String,
    val basePriceXaf: Int?,
    val enabled: Boolean
)
data class NettioPartnerCoverage(
    val id: String,
    val areaId: String,
    val city: String,
    val neighborhood: String,
    val radiusKm: Double,
    val enabled: Boolean
)
data class NettioPartnerAvailability(
    val id: String,
    val weekday: Int,
    val startsAt: String,
    val endsAt: String,
    val enabled: Boolean
)
data class NettioPartnerOffer(
    val offerId: String,
    val serviceName: String,
    val bookingReference: String,
    val address: String,
    val scheduledFor: String?,
    val expiresAt: String?
)
data class NettioPartnerDocument(
    val id: String,
    val documentType: String,
    val filename: String,
    val reviewStatus: String,
    val createdAt: String
)
data class NettioPartnerJob(
    val id: String,
    val bookingReference: String,
    val serviceName: String,
    val status: String,
    val address: String,
    val customerName: String,
    val customerPhone: String,
    val city: String,
    val neighborhood: String
)

private object NettioSessionVault {
    private const val PREFS = "nettio_secure_session"
    private const val KEY_ALIAS = "nettio_customer_session_aes_v1"
    private const val ACCESS = "access"
    private const val REFRESH = "refresh"

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = store.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }

    private fun encrypt(value: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(cipher.iv + encrypted, Base64.NO_WRAP)
    }

    private fun decrypt(value: String): String? {
        return try {
            val combined = Base64.decode(value, Base64.NO_WRAP)
            if (combined.size <= 12) null
            else {
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(
                    Cipher.DECRYPT_MODE,
                    key(),
                    GCMParameterSpec(128, combined.copyOfRange(0, 12))
                )
                String(cipher.doFinal(combined.copyOfRange(12, combined.size)), Charsets.UTF_8)
            }
        } catch (_: Exception) {
            null
        }
    }

    fun read(context: Context, name: String): String? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val decoded = prefs.getString(name, null)?.let(::decrypt) ?: return null
        if (decoded.isBlank()) prefs.edit().remove(name).apply()
        return decoded
    }

    fun save(context: Context, accessToken: String, refreshToken: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(ACCESS, encrypt(accessToken))
            .putString(REFRESH, encrypt(refreshToken))
            .apply()
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }

    fun hasSession(context: Context): Boolean = read(context, REFRESH) != null
}

object NettioApi {
    private const val BASE_URL = BuildConfig.NETTIO_API_BASE_URL
    private const val CONNECT_TIMEOUT_MS = 10_000
    private const val READ_TIMEOUT_MS = 15_000

    @Volatile private var accessToken: String? = null
    private val sessionLock = Any()

    private data class HttpResult(val status: Int, val body: JSONObject)

    private fun execute(path: String, method: String, body: JSONObject?, bearer: String? = null, extraHeaders: Map<String, String> = emptyMap()): HttpResult {
        val base = BASE_URL.trimEnd('/')
        if (!base.startsWith("https://")) throw IOException("Nettio's API address must use HTTPS.")
        val connection = (URL(base + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            setRequestProperty("Accept", "application/json")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
            if (!bearer.isNullOrBlank()) setRequestProperty("Authorization", "Bearer " + bearer)
            extraHeaders.forEach { (name, value) -> setRequestProperty(name, value) }
        }
        try {
            if (body != null) connection.outputStream.use {
                it.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val parsed = try { if (raw.isBlank()) JSONObject() else JSONObject(raw) }
            catch (_: Exception) { JSONObject() }
            return HttpResult(status, parsed)
        } finally {
            connection.disconnect()
        }
    }

    private fun errorMessage(result: HttpResult): String {
        val error = result.body.optJSONObject("error")
        return error?.optString("message")?.takeIf { it.isNotBlank() }
            ?: result.body.optString("message").takeIf { it.isNotBlank() }
            ?: "Nettio could not complete the request (" + result.status + "). Please try again."
    }

    private fun persistSession(context: Context, response: JSONObject) {
        val data = response.optJSONObject("data") ?: response
        val session = data.optJSONObject("session")
            ?: throw IOException("The sign-in response did not contain a customer session.")
        val access = session.optString("accessToken")
        val refresh = session.optString("refreshToken")
        if (access.isBlank() || refresh.isBlank()) throw IOException("The sign-in response was incomplete.")
        accessToken = access
        NettioSessionVault.save(context, access, refresh)
    }

    private fun refreshSession(context: Context): Boolean {
        val refresh = NettioSessionVault.read(context, "refresh") ?: return false
        val result = execute(
            "/api/v1/customer/auth/refresh",
            "POST",
            JSONObject().put("refresh_token", refresh)
        )
        if (result.status !in 200..299) {
            accessToken = null
            NettioSessionVault.clear(context)
            return false
        }
        persistSession(context, result.body)
        return true
    }

    private suspend fun request(
        context: Context,
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
        authenticated: Boolean = true,
        extraHeaders: Map<String, String> = emptyMap()
    ): JSONObject = withContext(Dispatchers.IO) {
        var token = if (authenticated) {
            accessToken ?: NettioSessionVault.read(context, "access")?.also { accessToken = it }
        } else null

        var result = execute(path, method, body, token, extraHeaders)
        if (authenticated && result.status == 401) {
            val refreshed = synchronized(sessionLock) { refreshSession(context) }
            if (refreshed) {
                token = accessToken
                result = execute(path, method, body, token, extraHeaders)
            }
        }
        if (result.status !in 200..299) throw IOException(errorMessage(result))
        result.body
    }

    suspend fun login(context: Context, identifier: String, password: String): NettioCustomer {
        val normalized = identifier.trim()
        val response = request(
            context,
            "/api/v1/customer/auth/login",
            method = "POST",
            body = JSONObject().put("email", normalized).put("password", password),
            authenticated = false
        )
        persistSession(context, response)
        val customer = response.optJSONObject("data")?.optJSONObject("customer")
            ?: throw IOException("Customer details were missing from the sign-in response.")
        return NettioCustomer(
            id = customer.optString("id"),
            fullName = customer.optString("fullName", "Nettio customer"),
            email = customer.optString("email"),
            city = customer.optString("city"),
            phone = customer.optString("phone").takeIf { it.isNotBlank() && it != "null" }
        )
    }

    suspend fun bookings(context: Context): List<NettioBooking> {
        val response = request(context, "/api/v1/customer/bookings")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(
                    NettioBooking(
                        id = item.optString("id"),
                        reference = item.optString("booking_reference", item.optString("id")),
                        serviceName = item.optString("service_name_en", "Nettio service"),
                        status = item.optString("status", "received"),
                        paymentStatus = item.optString("payment_status", "unknown"),
                        totalXaf = item.optInt("total_xaf", 0),
                        city = item.optString("city"),
                        neighborhood = item.optString("neighborhood"),
                        scheduledFor = item.optString("scheduled_for")
                            .takeIf { it.isNotBlank() && it != "null" }
                    )
                )
            }
        }
    }

    suspend fun notifications(context: Context): List<NettioNotification> {
        val response = request(context, "/api/v1/customer/notifications")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(
                    NettioNotification(
                        id = item.optString("id"),
                        title = item.optString("title_en").ifBlank { "Nettio update" },
                        body = item.optString("body_en"),
                        eventType = item.optString("event_type"),
                        createdAt = item.optString("created_at"),
                        isRead = item.optString("delivery_status") == "read" || item.optString("read_at").isNotBlank()
                    )
                )
            }
        }
    }

    suspend fun markNotificationRead(context: Context, id: String) {
        request(context, "/api/v1/customer/notifications", method = "PATCH", body = JSONObject().put("id", id))
    }

    suspend fun markAllNotificationsRead(context: Context) {
        request(context, "/api/v1/customer/notifications", method = "PATCH", body = JSONObject().put("mark_all", true))
    }

    suspend fun services(context: Context): List<NettioService> {
        val response = request(context, "/api/v1/services", authenticated = false)
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(NettioService(
                    id = item.optString("id"),
                    slug = item.optString("slug"),
                    division = item.optString("division"),
                    nameEn = item.optString("name_en"),
                    nameFr = item.optString("name_fr"),
                    unit = item.optString("unit")
                ))
            }
        }
    }

    suspend fun areas(context: Context): List<NettioArea> {
        val response = request(context, "/api/v1/areas", authenticated = false)
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(NettioArea(item.optString("id"), item.optString("city"), item.optString("neighborhood")))
            }
        }
    }

    suspend fun pricing(context: Context): List<NettioPrice> {
        val response = request(context, "/api/v1/pricing", authenticated = false)
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(NettioPrice(
                    slug = item.optString("slug"),
                    nameEn = item.optString("name_en"),
                    city = item.optString("city"),
                    neighborhood = item.optString("neighborhood"),
                    unitPriceXaf = item.optInt("unit_price_xaf"),
                    minFeeXaf = item.optInt("min_fee_xaf"),
                    unit = item.optString("unit")
                ))
            }
        }
    }

    suspend fun requestSignupOtp(context: Context, email: String) {
        request(
            context,
            "/api/v1/customer/auth/otp/request",
            method = "POST",
            body = JSONObject().put("email", email.trim().lowercase()).put("purpose", "signup"),
            authenticated = false
        )
    }

    suspend fun verifySignupOtp(context: Context, email: String, code: String, fullName: String): String {
        val response = request(
            context,
            "/api/v1/customer/auth/otp/verify",
            method = "POST",
            body = JSONObject().put("email", email.trim().lowercase()).put("purpose", "signup").put("code", code.trim()).put("full_name", fullName.trim()),
            authenticated = false
        )
        return response.optJSONObject("data")?.optString("verificationToken")
            ?.takeIf { !it.isNullOrBlank() }
            ?: throw IOException("The verification response did not contain a token.")
    }

    suspend fun register(
        context: Context,
        fullName: String,
        email: String,
        city: String,
        phone: String,
        password: String,
        verificationToken: String
    ): NettioCustomer {
        val body = JSONObject()
            .put("full_name", fullName.trim())
            .put("email", email.trim().lowercase())
            .put("city", city.trim())
            .put("password", password)
            .put("locale", "en")
            .put("verification_token", verificationToken)
        if (phone.isNotBlank()) body.put("phone", phone.trim().replace(" ", ""))
        val response = request(
            context,
            "/api/v1/customer/auth/register",
            method = "POST",
            body = body,
            authenticated = false
        )
        persistSession(context, response)
        val customer = response.optJSONObject("data")?.optJSONObject("customer")
            ?: throw IOException("Customer details were missing from the registration response.")
        return NettioCustomer(
            id = customer.optString("id"),
            fullName = customer.optString("fullName", fullName),
            email = customer.optString("email", email.trim()),
            city = customer.optString("city", city.trim()),
            phone = customer.optString("phone").takeIf { it.isNotBlank() && it != "null" }
        )
    }

    suspend fun requestPasswordResetOtp(context: Context, email: String) {
        request(
            context,
            "/api/v1/customer/auth/otp/request",
            method = "POST",
            body = JSONObject().put("email", email.trim().lowercase()).put("purpose", "password_reset"),
            authenticated = false
        )
    }

    suspend fun verifyPasswordResetOtp(context: Context, email: String, code: String): String {
        val response = request(
            context,
            "/api/v1/customer/auth/otp/verify",
            method = "POST",
            body = JSONObject().put("email", email.trim().lowercase()).put("purpose", "password_reset").put("code", code.trim()),
            authenticated = false
        )
        return response.optJSONObject("data")?.optString("verificationToken")
            ?.takeIf { !it.isNullOrBlank() }
            ?: throw IOException("The verification response did not contain a token.")
    }

    suspend fun resetCustomerPassword(context: Context, email: String, password: String, verificationToken: String) {
        request(
            context,
            "/api/v1/customer/auth/password-reset",
            method = "POST",
            body = JSONObject()
                .put("email", email.trim().lowercase())
                .put("password", password)
                .put("verification_token", verificationToken),
            authenticated = false
        )
    }

    suspend fun customerProfile(context: Context): NettioCustomer {
        val response = request(context, "/api/v1/customer/me")
        val customer = response.optJSONObject("data")
            ?: throw IOException("Your profile could not be loaded.")
        return NettioCustomer(
            id = customer.optString("id"),
            fullName = customer.optString("full_name"),
            email = customer.optString("email"),
            city = customer.optString("city"),
            phone = customer.optString("phone").takeIf { it.isNotBlank() && it != "null" }
        )
    }

    suspend fun updateCustomerProfile(
        context: Context,
        fullName: String,
        city: String,
        phone: String
    ): NettioCustomer {
        val body = JSONObject()
            .put("full_name", fullName.trim())
            .put("city", city.trim())
            .put("phone", phone.trim().replace(" ", ""))
        val response = request(context, "/api/v1/customer/me", method = "PATCH", body = body)
        val customer = response.optJSONObject("data")
            ?: throw IOException("Your profile could not be updated.")
        return NettioCustomer(
            id = customer.optString("id"),
            fullName = customer.optString("full_name"),
            email = customer.optString("email"),
            city = customer.optString("city"),
            phone = customer.optString("phone").takeIf { it.isNotBlank() && it != "null" }
        )
    }

    suspend fun communityMapReports(context: Context): List<NettioEnvironmentReport> {
        val response = request(context, "/api/v1/environment/map", authenticated = false)
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val lat = item.optDouble("latitude", Double.NaN).takeIf { it.isFinite() }
                val lng = item.optDouble("longitude", Double.NaN).takeIf { it.isFinite() }
                add(NettioEnvironmentReport(
                    id = item.optString("id"),
                    title = item.optString("title"),
                    reportType = item.optString("report_type"),
                    status = item.optString("status"),
                    description = item.optString("description"),
                    address = item.optString("address_text"),
                    latitude = lat,
                    longitude = lng,
                    city = item.optString("city"),
                    neighborhood = item.optString("neighborhood")
                ))
            }
        }
    }

    suspend fun submitEnvironmentReport(
        context: Context,
        reportType: String,
        title: String,
        description: String,
        address: String,
        latitude: Double?,
        longitude: Double?
    ) {
        val body = JSONObject()
            .put("report_type", reportType)
            .put("title", title.trim())
            .put("description", description.trim())
            .put("address_text", address.trim())
        if (latitude != null && longitude != null) {
            body.put("latitude", latitude)
            body.put("longitude", longitude)
        }
        request(context, "/api/v1/customer/environment/reports", method = "POST", body = body)
    }



    suspend fun createBooking(
        context: Context,
        serviceId: String,
        areaId: String,
        quantity: Double,
        address: String,
        notes: String,
        provider: String,
        email: String,
        idempotencyKey: String
    ): String {
        val response = request(
            context,
            "/api/v1/customer/bookings",
            method = "POST",
            body = JSONObject()
                .put("service_id", serviceId)
                .put("area_id", areaId)
                .put("quantity", quantity)
                .put("address_text", address.trim())
                .put("customer_notes", notes.trim())
                .put("payment_provider", provider),
            extraHeaders = mapOf("Idempotency-Key" to idempotencyKey)
        )
        return response.optJSONObject("data")?.optJSONObject("payment")?.optString("reference")
            ?.takeIf { !it.isNullOrBlank() }
            ?: throw IOException("Booking was created, but its payment reference was missing.")
    }

    suspend fun createCheckout(context: Context, paymentReference: String, email: String): String {
        val response = request(
            context,
            "/api/v1/customer/payments/checkout",
            method = "POST",
            body = JSONObject().put("payment_reference", paymentReference).put("customer_email", email.trim())
        )
        return response.optJSONObject("data")?.optString("checkout_url")
            ?.takeIf { !it.isNullOrBlank() }
            ?: throw IOException("The payment provider did not return a checkout address.")
    }

    suspend fun partnerDocuments(context: Context): List<NettioPartnerDocument> {
        val response = request(context, "/api/v1/partner/documents")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                add(NettioPartnerDocument(
                    id = item.optString("id"),
                    documentType = item.optString("document_type"),
                    filename = item.optString("original_filename"),
                    reviewStatus = item.optString("review_status"),
                    createdAt = item.optString("created_at")
                ))
            }
        }
    }

    suspend fun uploadPartnerDocument(
        context: Context,
        documentType: String,
        filename: String,
        mimeType: String,
        bytes: ByteArray
    ): NettioPartnerDocument {
        if (bytes.isEmpty() || bytes.size > 10 * 1024 * 1024) {
            throw IOException("Documents must be smaller than 10 MB.")
        }
        if (mimeType !in setOf("application/pdf", "image/jpeg", "image/png", "image/webp")) {
            throw IOException("Choose a PDF, JPEG, PNG or WebP document.")
        }

        val prepared = request(
            context,
            "/api/v1/partner/documents/upload-url",
            method = "POST",
            body = JSONObject()
                .put("document_type", documentType)
                .put("filename", filename)
                .put("mime_type", mimeType)
                .put("file_size_bytes", bytes.size)
        )
        val data = prepared.optJSONObject("data") ?: throw IOException("The secure upload link was missing.")
        val uploadUrl = data.optString("upload_url")
        val token = data.optString("upload_token")
        val url = try { URL(uploadUrl) } catch (_: Exception) { throw IOException("The secure upload link was invalid.") }
        if (url.protocol != "https:" || !url.host.endsWith(".storage.c-9.eu-central-1.aws.neon.tech")) {
            throw IOException("The secure upload link used an unexpected storage destination.")
        }

        withContext(Dispatchers.IO) {
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "PUT"
                connectTimeout = 15_000
                readTimeout = 30_000
                doOutput = true
                setFixedLengthStreamingMode(bytes.size)
                setRequestProperty("Content-Type", mimeType)
            }
            try {
                connection.outputStream.use { it.write(bytes) }
                val status = connection.responseCode
                if (status !in 200..299) throw IOException("Private document upload failed (" + status + ").")
            } finally {
                connection.disconnect()
            }
        }

        val completed = request(
            context,
            "/api/v1/partner/documents/complete",
            method = "POST",
            body = JSONObject().put("upload_token", token)
        )
        val document = completed.optJSONObject("data") ?: throw IOException("Document review submission was not confirmed.")
        return NettioPartnerDocument(
            id = document.optString("id"),
            documentType = document.optString("document_type"),
            filename = document.optString("original_filename"),
            reviewStatus = document.optString("review_status"),
            createdAt = document.optString("created_at")
        )
    }

    suspend fun partnerProfile(context: Context): NettioPartnerProfile? {
        val response = request(context, "/api/v1/partner/profile")
        val item = response.optJSONObject("data") ?: return null
        return NettioPartnerProfile(
            id = item.optString("id"),
            displayName = item.optString("display_name"),
            partnerType = item.optString("partner_type"),
            verificationStatus = item.optString("verification_status"),
            operatingStatus = item.optString("operating_status"),
            acceptingJobs = item.optBoolean("accepting_jobs"),
            serviceCapacity = item.optInt("service_capacity", 1),
            activeJobs = item.optInt("active_jobs"),
            completedJobs = item.optInt("completed_jobs")
        )
    }

    suspend fun createPartnerProfile(
        context: Context,
        displayName: String,
        legalName: String,
        partnerType: String,
        email: String
    ): NettioPartnerProfile {
        val response = request(
            context,
            "/api/v1/partner/profile",
            method = "POST",
            body = JSONObject()
                .put("display_name", displayName.trim())
                .put("legal_name", legalName.trim())
                .put("partner_type", partnerType)
                .put("email", email.trim())
        )
        val item = response.optJSONObject("data") ?: throw IOException("Partner profile response was missing.")
        return NettioPartnerProfile(
            id = item.optString("id"),
            displayName = item.optString("display_name"),
            partnerType = item.optString("partner_type"),
            verificationStatus = item.optString("verification_status"),
            operatingStatus = item.optString("operating_status"),
            acceptingJobs = item.optBoolean("accepting_jobs"),
            serviceCapacity = 1,
            activeJobs = 0,
            completedJobs = 0
        )
    }

    suspend fun partnerCapabilities(context: Context): List<NettioPartnerCapability> {
        val response = request(context, "/api/v1/partner/capabilities")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                add(NettioPartnerCapability(
                    id = item.optString("id"),
                    serviceId = item.optString("service_id"),
                    serviceName = item.optString("name_en"),
                    pricingMode = item.optString("pricing_mode"),
                    basePriceXaf = if (item.isNull("partner_base_price_xaf")) null else item.optInt("partner_base_price_xaf"),
                    enabled = item.optBoolean("enabled")
                ))
            }
        }
    }

    suspend fun setPartnerCapability(context: Context, serviceId: String, pricingMode: String, basePriceXaf: Int?) {
        val body = JSONObject()
            .put("service_id", serviceId)
            .put("pricing_mode", pricingMode)
            .put("partner_base_price_xaf", basePriceXaf ?: JSONObject.NULL)
        request(context, "/api/v1/partner/capabilities", method = "POST", body = body)
    }

    suspend fun partnerCoverage(context: Context): List<NettioPartnerCoverage> {
        val response = request(context, "/api/v1/partner/coverage")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                add(NettioPartnerCoverage(
                    id = item.optString("id"),
                    areaId = item.optString("area_id"),
                    city = item.optString("city"),
                    neighborhood = item.optString("neighborhood"),
                    radiusKm = item.optDouble("radius_km"),
                    enabled = item.optBoolean("enabled")
                ))
            }
        }
    }

    suspend fun addPartnerCoverage(context: Context, areaId: String, radiusKm: Double) {
        request(
            context,
            "/api/v1/partner/coverage",
            method = "POST",
            body = JSONObject().put("area_id", areaId).put("radius_km", radiusKm).put("priority", 100)
        )
    }

    suspend fun partnerAvailability(context: Context): List<NettioPartnerAvailability> {
        val response = request(context, "/api/v1/partner/availability")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                add(NettioPartnerAvailability(
                    id = item.optString("id"),
                    weekday = item.optInt("weekday"),
                    startsAt = item.optString("starts_at").take(5),
                    endsAt = item.optString("ends_at").take(5),
                    enabled = item.optBoolean("enabled")
                ))
            }
        }
    }

    suspend fun addPartnerAvailability(context: Context, weekday: Int, startsAt: String, endsAt: String) {
        request(
            context,
            "/api/v1/partner/availability",
            method = "POST",
            body = JSONObject().put("weekday", weekday).put("starts_at", startsAt).put("ends_at", endsAt)
        )
    }

    suspend fun deletePartnerAvailability(context: Context, id: String) {
        request(context, "/api/v1/partner/availability", method = "DELETE", body = JSONObject().put("id", id))
    }

    suspend fun partnerOffers(context: Context): List<NettioPartnerOffer> {
        val response = request(context, "/api/v1/partner/offers")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                add(NettioPartnerOffer(
                    offerId = item.optString("offer_id"),
                    serviceName = item.optString("service_name"),
                    bookingReference = item.optString("booking_reference"),
                    address = item.optString("address_text"),
                    scheduledFor = item.optString("scheduled_for").takeIf { it.isNotBlank() && it != "null" },
                    expiresAt = item.optString("expires_at").takeIf { it.isNotBlank() && it != "null" }
                ))
            }
        }
    }

    suspend fun respondToPartnerOffer(context: Context, offerId: String, action: String) {
        request(
            context,
            "/api/v1/partner/offers/" + offerId + "/respond",
            method = "POST",
            body = JSONObject().put("action", action)
        )
    }

    suspend fun partnerJobs(context: Context): List<NettioPartnerJob> {
        val response = request(context, "/api/v1/partner/jobs")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                add(NettioPartnerJob(
                    id = item.optString("id"),
                    bookingReference = item.optString("booking_reference"),
                    serviceName = item.optString("service_name_en"),
                    status = item.optString("status"),
                    address = item.optString("address_text"),
                    customerName = item.optString("customer_name"),
                    customerPhone = item.optString("customer_phone"),
                    city = item.optString("city"),
                    neighborhood = item.optString("neighborhood")
                ))
            }
        }
    }

    suspend fun updatePartnerJob(context: Context, orderId: String, status: String) {
        request(
            context,
            "/api/v1/partner/orders/" + orderId + "/status",
            method = "POST",
            body = JSONObject().put("status", status)
        )
    }

    suspend fun myEnvironmentReports(context: Context): List<NettioEnvironmentReport> {
        val response = request(context, "/api/v1/customer/environment/reports")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val lat = item.optDouble("latitude", Double.NaN).takeIf { it.isFinite() }
                val lng = item.optDouble("longitude", Double.NaN).takeIf { it.isFinite() }
                add(NettioEnvironmentReport(
                    id = item.optString("id"),
                    title = item.optString("title"),
                    reportType = item.optString("report_type"),
                    status = item.optString("status"),
                    description = item.optString("description"),
                    address = item.optString("address_text"),
                    latitude = lat,
                    longitude = lng,
                    city = "",
                    neighborhood = ""
                ))
            }
        }
    }

    suspend fun supportTickets(context: Context): List<NettioSupportTicket> {
        val response = request(context, "/api/v1/customer/support/tickets")
        val array = response.optJSONArray("data") ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val messages = item.optJSONArray("messages")
                val lastMessage = if (messages != null && messages.length() > 0) {
                    messages.optJSONObject(messages.length() - 1)?.optString("message").orEmpty()
                } else ""
                add(NettioSupportTicket(
                    id = item.optString("id"),
                    reference = item.optString("ticket_reference"),
                    category = item.optString("category"),
                    subject = item.optString("subject"),
                    status = item.optString("status"),
                    updatedAt = item.optString("updated_at").ifBlank { item.optString("created_at") },
                    lastMessage = lastMessage
                ))
            }
        }
    }

    suspend fun createSupportTicket(context: Context, category: String, subject: String, message: String) {
        request(
            context,
            "/api/v1/customer/support/tickets",
            method = "POST",
            body = JSONObject()
                .put("category", category)
                .put("subject", subject.trim())
                .put("message", message.trim())
        )
    }

    suspend fun logout(context: Context) {
        try { request(context, "/api/v1/customer/auth/logout", method = "POST", body = JSONObject()) }
        catch (_: Exception) { }
        accessToken = null
        NettioSessionVault.clear(context)
    }

    fun hasSavedSession(context: Context): Boolean = NettioSessionVault.hasSession(context)
}
