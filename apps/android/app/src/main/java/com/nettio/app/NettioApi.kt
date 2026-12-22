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

data class NettioCustomer(val id: String, val fullName: String, val phone: String)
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
data class NettioNotification(
    val id: String,
    val title: String,
    val body: String,
    val eventType: String,
    val createdAt: String,
    val isRead: Boolean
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

    suspend fun login(context: Context, phone: String, password: String): NettioCustomer {
        val normalized = phone.trim().replace(" ", "")
        val response = request(
            context,
            "/api/v1/customer/auth/login",
            method = "POST",
            body = JSONObject().put("phone", normalized).put("password", password),
            authenticated = false
        )
        persistSession(context, response)
        val customer = response.optJSONObject("data")?.optJSONObject("customer")
            ?: throw IOException("Customer details were missing from the sign-in response.")
        return NettioCustomer(
            id = customer.optString("id"),
            fullName = customer.optString("fullName", "Nettio customer"),
            phone = customer.optString("phone", normalized)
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

    suspend fun requestSignupOtp(context: Context, phone: String) {
        request(
            context,
            "/api/v1/customer/auth/otp/request",
            method = "POST",
            body = JSONObject().put("phone", phone.trim().replace(" ", "")).put("purpose", "signup"),
            authenticated = false
        )
    }

    suspend fun verifySignupOtp(context: Context, phone: String, code: String): String {
        val response = request(
            context,
            "/api/v1/customer/auth/otp/verify",
            method = "POST",
            body = JSONObject().put("phone", phone.trim().replace(" ", "")).put("purpose", "signup").put("code", code.trim()),
            authenticated = false
        )
        return response.optJSONObject("data")?.optString("verificationToken")
            ?.takeIf { !it.isNullOrBlank() }
            ?: throw IOException("The verification response did not contain a token.")
    }

    suspend fun register(
        context: Context,
        fullName: String,
        phone: String,
        password: String,
        verificationToken: String
    ): NettioCustomer {
        val response = request(
            context,
            "/api/v1/customer/auth/register",
            method = "POST",
            body = JSONObject()
                .put("full_name", fullName.trim())
                .put("phone", phone.trim().replace(" ", ""))
                .put("password", password)
                .put("locale", "en")
                .put("verification_token", verificationToken),
            authenticated = false
        )
        persistSession(context, response)
        val customer = response.optJSONObject("data")?.optJSONObject("customer")
            ?: throw IOException("Customer details were missing from the registration response.")
        return NettioCustomer(
            id = customer.optString("id"),
            fullName = customer.optString("fullName", fullName),
            phone = customer.optString("phone", phone)
        )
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

    suspend fun logout(context: Context) {
        try { request(context, "/api/v1/customer/auth/logout", method = "POST", body = JSONObject()) }
        catch (_: Exception) { }
        accessToken = null
        NettioSessionVault.clear(context)
    }

    fun hasSavedSession(context: Context): Boolean = NettioSessionVault.hasSession(context)
}
