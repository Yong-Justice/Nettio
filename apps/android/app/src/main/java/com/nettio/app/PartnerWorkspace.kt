package com.nettio.app

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private val PartnerInk = Color(0xFF202C27)
private val PartnerGreen = Color(0xFF16845B)
private val PartnerMuted = Color(0xFF7B8982)
private val PartnerCanvas = Color(0xFFF7F8F5)
private val PartnerWhite = Color(0xFFFFFFFF)
private val PartnerMint = Color(0xFFE8F4EC)
private val PartnerDays = listOf("Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday")
private val PartnerTypes = listOf(
    "individual" to "Individual provider",
    "business" to "Registered business",
    "cleaning_team" to "Cleaning team",
    "laundry" to "Laundry operator",
    "waste_operator" to "Waste operator",
    "equipment_rental" to "Equipment rental",
    "product_supplier" to "Product supplier",
    "institutional_operator" to "Institutional operator"
)
private val PartnerPricingModes = listOf(
    "unit" to "Per unit",
    "fixed" to "Fixed price",
    "hourly" to "Hourly",
    "weight" to "By weight",
    "per_item" to "Per item",
    "per_bin" to "Per bin",
    "per_route" to "Per route",
    "site_quote" to "Site quote",
    "inspection_required" to "Inspection required"
)

@Composable
fun NettioPartnerWorkspace(onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var profile by remember { mutableStateOf<NettioPartnerProfile?>(null) }
    var services by remember { mutableStateOf(emptyList<NettioService>()) }
    var areas by remember { mutableStateOf(emptyList<NettioArea>()) }
    var capabilities by remember { mutableStateOf(emptyList<NettioPartnerCapability>()) }
    var coverage by remember { mutableStateOf(emptyList<NettioPartnerCoverage>()) }
    var availability by remember { mutableStateOf(emptyList<NettioPartnerAvailability>()) }
    var partnerDocuments by remember { mutableStateOf(emptyList<NettioPartnerDocument>()) }
    var offers by remember { mutableStateOf(emptyList<NettioPartnerOffer>()) }
    var jobs by remember { mutableStateOf(emptyList<NettioPartnerJob>()) }

    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }

    var refreshKey by remember { mutableIntStateOf(0) }
    var profileName by rememberSaveable { mutableStateOf("") }
    var legalName by rememberSaveable { mutableStateOf("") }
    var partnerEmail by rememberSaveable { mutableStateOf("") }
    var partnerType by rememberSaveable { mutableStateOf("individual") }

    var selectedServiceId by rememberSaveable { mutableStateOf("") }
    var selectedPricingMode by rememberSaveable { mutableStateOf("unit") }
    var basePrice by rememberSaveable { mutableStateOf("") }
    var selectedAreaId by rememberSaveable { mutableStateOf("") }
    var coverageRadius by rememberSaveable { mutableStateOf("3") }
    var selectedDay by rememberSaveable { mutableIntStateOf(1) }
    var startTime by rememberSaveable { mutableStateOf("08:00") }
    var endTime by rememberSaveable { mutableStateOf("17:00") }
    var selectedDocumentType by rememberSaveable { mutableStateOf("national_id") }

    fun refreshData() {
        refreshKey++
    }

    LaunchedEffect(refreshKey) {
        loading = true
        error = ""
        try {
            profile = NettioApi.partnerProfile(context)
            services = NettioApi.services(context)
            areas = NettioApi.areas(context)
            selectedServiceId = selectedServiceId.ifBlank { services.firstOrNull()?.id.orEmpty() }
            selectedAreaId = selectedAreaId.ifBlank { areas.firstOrNull()?.id.orEmpty() }
            if (profile != null) {
                capabilities = NettioApi.partnerCapabilities(context)
                coverage = NettioApi.partnerCoverage(context)
                availability = NettioApi.partnerAvailability(context)
                partnerDocuments = NettioApi.partnerDocuments(context)
                jobs = if (profile?.verificationStatus == "verified") NettioApi.partnerJobs(context) else emptyList()
                offers = if (profile?.verificationStatus == "verified" &&
                    profile?.operatingStatus == "active" && profile?.acceptingJobs == true
                ) NettioApi.partnerOffers(context) else emptyList()
            } else {
                capabilities = emptyList()
                coverage = emptyList()
                availability = emptyList()
                jobs = emptyList()
                offers = emptyList()
            }
        } catch (cause: Exception) {
            error = cause.message ?: "Unable to load your partner workspace."
        } finally {
            loading = false
        }
    }

    suspend fun perform(message: String, action: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = ""
        notice = ""
        try {
            action()
            notice = message
            refreshData()
        } catch (cause: Exception) {
            error = cause.message ?: "The partner update could not be saved."
        } finally {
            busy = false
        }
    }

    val documentTypes = listOf(
        "national_id" to "National identity card",
        "business_registration" to "Business registration",
        "tax_document" to "Tax document",
        "ni u" to "NIU certificate",
        "insurance" to "Insurance",
        "waste_authorisation" to "Waste authorisation",
        "disposal_agreement" to "Disposal agreement",
        "equipment_proof" to "Equipment ownership or rental proof",
        "other" to "Other supporting document"
    )
    val documentPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                perform("Document uploaded and submitted for Nettio review.") {
                    val mime = context.contentResolver.getType(uri)
                        ?: throw IllegalStateException("The selected file type could not be identified.")
                    val filename = withContext(Dispatchers.IO) {
                        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                            if (cursor.moveToFirst()) cursor.getString(0) else "supporting-document"
                        } ?: "supporting-document"
                    }
                    val bytes = withContext(Dispatchers.IO) {
                        context.contentResolver.openInputStream(uri)?.use { stream ->
                            val output = java.io.ByteArrayOutputStream()
                            val buffer = ByteArray(8192)
                            var total = 0
                            while (true) {
                                val count = stream.read(buffer)
                                if (count < 0) break
                                total += count
                                if (total > 10 * 1024 * 1024) throw IllegalStateException("Choose a document smaller than 10 MB.")
                                output.write(buffer, 0, count)
                            }
                            output.toByteArray()
                        } ?: throw IllegalStateException("The selected file could not be opened.")
                    }
                    NettioApi.uploadPartnerDocument(context, selectedDocumentType, filename, mime, bytes)
                }
            }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(PartnerCanvas),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 20.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(13.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onBack) { Text("‹ Back", color = PartnerGreen) }
                Column(Modifier.weight(1f)) {
                    Text("Partner workspace", color = PartnerInk, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    Text("Manage your provider profile and service activity.", color = PartnerMuted, fontSize = 11.sp)
                }
                TextButton(onClick = { refreshData() }, enabled = !busy) { Text("Refresh") }
            }
        }

        if (loading) item {
            Surface(color = PartnerWhite, shape = RoundedCornerShape(16.dp)) {
                Row(Modifier.fillMaxWidth().padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = PartnerGreen)
                    Spacer(Modifier.width(10.dp))
                    Text("Loading partner workspace…", color = PartnerMuted, fontSize = 12.sp)
                }
            }
        }

        if (error.isNotBlank()) item {
            Surface(color = Color(0xFFFFF0EB), shape = RoundedCornerShape(13.dp)) {
                Text(error, Modifier.fillMaxWidth().padding(13.dp), color = Color(0xFF9C3F30), fontSize = 12.sp)
            }
        }
        if (notice.isNotBlank()) item {
            Surface(color = PartnerMint, shape = RoundedCornerShape(13.dp)) {
                Text(notice, Modifier.fillMaxWidth().padding(13.dp), color = PartnerGreen, fontSize = 12.sp)
            }
        }

        val currentProfile = profile
        if (!loading && currentProfile == null) {
            item {
                PartnerSection("Become a Nettio service partner",
                    "Create a provider profile. Your account stays paused until Nettio reviews your documents and verifies your business or identity.")
            }
            item {
                PartnerPanel {
                    PartnerInput("Display or business name", profileName, { profileName = it })
                    PartnerInput("Legal name (optional)", legalName, { legalName = it })
                    PartnerInput("Contact email (optional)", partnerEmail, { partnerEmail = it })
                    Text("Partner type", color = PartnerInk, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                    PartnerDropdown(
                        value = PartnerTypes.firstOrNull { it.first == partnerType }?.second ?: "Individual provider",
                        options = PartnerTypes.map { it.second },
                        onSelected = { label -> partnerType = PartnerTypes.firstOrNull { it.second == label }?.first ?: "individual" }
                    )
                    Button(
                        onClick = {
                            scope.launch {
                                perform("Partner profile created. Your profile is awaiting Nettio verification.") {
                                    profile = NettioApi.createPartnerProfile(context, profileName, legalName, partnerType, partnerEmail)
                                }
                            }
                        },
                        enabled = !busy && profileName.trim().length >= 2,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (busy) "Saving…" else "Submit partner profile") }
                }
            }
        }

        if (!loading && currentProfile != null) {
            item {
                PartnerPanel {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(currentProfile.displayName, color = PartnerInk, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                            Text(currentProfile.partnerType.replace('_',' '), color = PartnerMuted, fontSize = 11.sp)
                        }
                        PartnerStateTag(currentProfile.verificationStatus)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        PartnerMetric("Active jobs", currentProfile.activeJobs.toString(), Modifier.weight(1f))
                        PartnerMetric("Completed", currentProfile.completedJobs.toString(), Modifier.weight(1f))
                    }
                    Text(
                        when {
                            currentProfile.verificationStatus != "verified" -> "Your profile is waiting for Nettio's document and identity review. Job offers are disabled until verification is complete."
                            currentProfile.operatingStatus != "active" -> "Your profile is verified but paused. Nettio operations must activate job acceptance after checking your setup."
                            currentProfile.acceptingJobs -> "You are eligible to receive new offers in your configured services and coverage areas."
                            else -> "Your profile is verified but is not currently accepting new offers."
                        },
                        color = PartnerMuted, fontSize = 11.sp, lineHeight = 16.sp
                    )
                }
            }

            item {
                PartnerSection("Verification documents", "Upload clear, current documents. Nettio staff review them before your provider profile can be activated.")
            }
            item {
                PartnerPanel {
                    PartnerDropdown(
                        value = documentTypes.firstOrNull { it.first == selectedDocumentType }?.second ?: "National identity card",
                        options = documentTypes.map { it.second },
                        onSelected = { label -> selectedDocumentType = documentTypes.firstOrNull { it.second == label }?.first ?: "other" }
                    )
                    Button(
                        onClick = { documentPicker.launch(arrayOf("application/pdf","image/jpeg","image/png","image/webp")) },
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (busy) "Uploading…" else "Choose and upload document") }
                    if (partnerDocuments.isEmpty()) {
                        PartnerSmallNote("No documents have been submitted yet.")
                    } else {
                        partnerDocuments.forEach { document ->
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(document.filename.ifBlank { document.documentType.replace('_',' ') }, color = PartnerInk, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                    Text(document.documentType.replace('_',' '), color = PartnerMuted, fontSize = 10.sp)
                                }
                                PartnerStateTag(document.reviewStatus)
                            }
                        }
                    }
                    PartnerSmallNote("Uploads are stored privately. Only authorised Nettio reviewers can open them using a short-lived secure link.")
                }
            }

            item {
                PartnerSection("1. Services you provide", "Choose only work your team or business can fulfil. Nettio operations will review your setup.")
            }
            item {
                PartnerPanel {
                    PartnerDropdown(
                        value = services.firstOrNull { it.id == selectedServiceId }?.nameEn ?: "Choose a service",
                        options = services.map { it.nameEn },
                        onSelected = { label -> selectedServiceId = services.firstOrNull { it.nameEn == label }?.id.orEmpty() }
                    )
                    PartnerDropdown(
                        value = PartnerPricingModes.firstOrNull { it.first == selectedPricingMode }?.second ?: "Per unit",
                        options = PartnerPricingModes.map { it.second },
                        onSelected = { label -> selectedPricingMode = PartnerPricingModes.firstOrNull { it.second == label }?.first ?: "unit" }
                    )
                    PartnerInput("Your base quote in FCFA (optional)", basePrice, { basePrice = it.filter(Char::isDigit).take(9) })
                    Button(
                        onClick = {
                            scope.launch {
                                perform("Service capability saved.") {
                                    NettioApi.setPartnerCapability(context, selectedServiceId, selectedPricingMode, basePrice.toIntOrNull())
                                }
                            }
                        },
                        enabled = !busy && selectedServiceId.isNotBlank(),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Add or update service") }
                    if (capabilities.isNotEmpty()) {
                        Divider()
                        capabilities.forEach { item ->
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(item.serviceName, color = PartnerInk, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    Text(item.pricingMode.replace('_',' '), color = PartnerMuted, fontSize = 10.sp)
                                }
                                PartnerStateTag(if (item.enabled) "enabled" else "disabled")
                            }
                        }
                    } else {
                        PartnerSmallNote("No services added yet.")
                    }
                }
            }

            item { PartnerSection("2. Areas you cover", "Select only active Nettio neighborhoods where your team can reliably provide the service.") }
            item {
                PartnerPanel {
                    PartnerDropdown(
                        value = areas.firstOrNull { it.id == selectedAreaId }?.let { it.neighborhood + ", " + it.city } ?: "No active areas",
                        options = areas.map { it.neighborhood + ", " + it.city },
                        onSelected = { label -> selectedAreaId = areas.firstOrNull { it.neighborhood + ", " + it.city == label }?.id.orEmpty() }
                    )
                    PartnerInput("Coverage radius in km", coverageRadius, { coverageRadius = it.filter { ch -> ch.isDigit() || ch == '.' }.take(5) })
                    Button(
                        onClick = {
                            scope.launch {
                                perform("Coverage area saved.") {
                                    val radius = coverageRadius.toDoubleOrNull() ?: 3.0
                                    NettioApi.addPartnerCoverage(context, selectedAreaId, radius)
                                }
                            }
                        },
                        enabled = !busy && selectedAreaId.isNotBlank() && areas.isNotEmpty(),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Add or update area") }
                    if (areas.isEmpty()) PartnerSmallNote("Nettio has not enabled service neighborhoods yet.")
                    coverage.forEach { item ->
                        Text("✓ " + item.neighborhood + ", " + item.city + " · " + item.radiusKm + " km", color = PartnerMuted, fontSize = 11.sp)
                    }
                }
            }

            item { PartnerSection("3. Working hours", "Set the days and time windows when you can receive work.") }
            item {
                PartnerPanel {
                    PartnerDropdown(
                        value = PartnerDays.getOrElse(selectedDay) { "Tuesday" },
                        options = PartnerDays,
                        onSelected = { label -> selectedDay = PartnerDays.indexOf(label).coerceAtLeast(0) }
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PartnerInput("From (HH:MM)", startTime, { startTime = it.take(5) }, Modifier.weight(1f))
                        PartnerInput("Until (HH:MM)", endTime, { endTime = it.take(5) }, Modifier.weight(1f))
                    }
                    Button(
                        onClick = {
                            scope.launch {
                                perform("Availability window saved.") {
                                    NettioApi.addPartnerAvailability(context, selectedDay, startTime, endTime)
                                }
                            }
                        },
                        enabled = !busy && startTime.matches(Regex("^([01]\\d|2[0-3]):[0-5]\\d$")) &&
                            endTime.matches(Regex("^([01]\\d|2[0-3]):[0-5]\\d$")) && startTime < endTime,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Add working hours") }
                    availability.forEach { item ->
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(PartnerDays.getOrElse(item.weekday) { "Day" } + " · " + item.startsAt + "–" + item.endsAt,
                                Modifier.weight(1f), color = PartnerMuted, fontSize = 11.sp)
                            TextButton(onClick = {
                                scope.launch { perform("Availability window removed.") { NettioApi.deletePartnerAvailability(context, item.id) } }
                            }, enabled = !busy) { Text("Remove", color = Color(0xFF9C3F30)) }
                        }
                    }
                }
            }

            if (currentProfile.verificationStatus == "verified") {
                item { PartnerSection("4. Incoming offers", "Offers expire. Accept only jobs you can complete within the shown details and time window.") }
                if (currentProfile.operatingStatus == "active" && currentProfile.acceptingJobs) {
                    if (offers.isEmpty()) item { PartnerSmallNote("No active offers right now. Keep your availability current.") }
                    items(offers, key = { it.offerId }) { offer ->
                        PartnerPanel {
                            Text(offer.serviceName, color = PartnerInk, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(offer.bookingReference, color = PartnerMuted, fontSize = 10.sp)
                            Text(offer.address, color = PartnerInk, fontSize = 12.sp)
                            offer.scheduledFor?.let { Text("Scheduled: " + it.replace('T',' ').take(16), color = PartnerMuted, fontSize = 10.sp) }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        scope.launch {
                                            perform("Offer accepted. The customer has been notified.") {
                                                NettioApi.respondToPartnerOffer(context, offer.offerId, "accept")
                                            }
                                        }
                                    },
                                    enabled = !busy,
                                    modifier = Modifier.weight(1f)
                                ) { Text("Accept") }
                                OutlinedButton(
                                    onClick = {
                                        scope.launch { perform("Offer declined.") { NettioApi.respondToPartnerOffer(context, offer.offerId, "decline") } }
                                    },
                                    enabled = !busy,
                                    modifier = Modifier.weight(1f)
                                ) { Text("Decline") }
                            }
                        }
                    }
                } else item { PartnerSmallNote("New offers are paused until operations activates your verified profile.") }

                item { PartnerSection("5. Assigned jobs", "Update the service status as work progresses. Each change appears in the customer's Nettio app.") }
                if (jobs.isEmpty()) item { PartnerSmallNote("No assigned jobs yet.") }
                items(jobs, key = { it.id }) { job ->
                    PartnerPanel {
                        Text(job.serviceName, color = PartnerInk, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text(job.bookingReference + " · " + job.status.replace('_',' '), color = PartnerMuted, fontSize = 10.sp)
                        Text(job.address + ", " + job.neighborhood + ", " + job.city, color = PartnerInk, fontSize = 11.sp)
                        Text(job.customerName + " · " + job.customerPhone, color = PartnerMuted, fontSize = 11.sp)
                        val next = when (job.status) {
                            "provider_confirmed" -> "on_the_way"
                            "on_the_way" -> "in_progress"
                            "in_progress" -> if (job.serviceName.contains("laundry", true) || job.serviceName.contains("dry clean", true)) "ready_for_return" else "completed"
                            "ready_for_return" -> "completed"
                            else -> null
                        }
                        if (next != null) {
                            Button(
                                onClick = {
                                    scope.launch {
                                        perform("Booking updated: " + next.replace('_',' ') + ".") {
                                            NettioApi.updatePartnerJob(context, job.id, next)
                                        }
                                    }
                                },
                                enabled = !busy,
                                modifier = Modifier.fillMaxWidth()
                            ) { Text(
                                when (next) {
                                    "on_the_way" -> "I'm on the way"
                                    "in_progress" -> "Start work"
                                    "ready_for_return" -> "Ready to return items"
                                    else -> "Mark completed"
                                }
                            ) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PartnerSection(title: String, description: String) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(title, color = PartnerInk, fontSize = 15.sp, fontWeight = FontWeight.Bold)
        Text(description, color = PartnerMuted, fontSize = 11.sp, lineHeight = 15.sp)
    }
}

@Composable
private fun PartnerPanel(content: @Composable ColumnScope.() -> Unit) {
    Surface(color = PartnerWhite, shape = RoundedCornerShape(17.dp), shadowElevation = 1.dp) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(9.dp), content = content)
    }
}

@Composable
private fun PartnerInput(
    label: String,
    value: String,
    onValue: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValue,
        modifier = modifier.fillMaxWidth(),
        singleLine = true,
        label = { Text(label) }
    )
}

@Composable
private fun PartnerDropdown(value: String, options: List<String>, onSelected: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth()) {
        OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) {
            Text(value, Modifier.weight(1f), maxLines = 1)
            Text("⌄")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(option) },
                    onClick = { expanded = false; onSelected(option) }
                )
            }
        }
    }
}

@Composable
private fun PartnerStateTag(value: String) {
    val good = value == "verified" || value == "enabled" || value == "active"
    Surface(color = if (good) PartnerMint else Color(0xFFFFF2E7), shape = RoundedCornerShape(20.dp)) {
        Text(value.replace('_',' '), Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
            color = if (good) PartnerGreen else Color(0xFF9A6736), fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun PartnerMetric(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(color = PartnerCanvas, shape = RoundedCornerShape(12.dp), modifier = modifier) {
        Column(Modifier.padding(10.dp)) {
            Text(value, color = PartnerInk, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            Text(label, color = PartnerMuted, fontSize = 10.sp)
        }
    }
}

@Composable
private fun PartnerSmallNote(text: String) {
    Surface(color = PartnerCanvas, shape = RoundedCornerShape(12.dp)) {
        Text(text, Modifier.fillMaxWidth().padding(12.dp), color = PartnerMuted, fontSize = 11.sp, lineHeight = 15.sp)
    }
}
