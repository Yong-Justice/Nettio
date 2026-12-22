package com.nettio.app

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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

private val BookInk = Color(0xFF202C27)
private val BookEmerald = Color(0xFF16845B)
private val BookMuted = Color(0xFF7B8982)
private val BookCanvas = Color(0xFFF7F8F5)
private val BookWhite = Color(0xFFFFFFFF)
private val BookMint = Color(0xFFE8F4EC)

private data class NettioBookableSelection(
    val serviceId: String,
    val areaId: String,
    val serviceName: String,
    val areaName: String,
    val unit: String,
    val unitPrice: Int,
    val minimumFee: Int
)

private fun divisionsForCategory(name: String): Set<String> = when (name) {
    "Home cleaning" -> setOf("home_cleaning")
    "Office cleaning" -> setOf("office_cleaning")
    "Laundry" -> setOf("laundry")
    "Waste collection" -> setOf("waste")
    "Specialist cleaning" -> setOf("specialist")
    "Equipment rental" -> setOf("rental")
    "Products & supplies" -> setOf("products")
    "Business contracts" -> setOf("event_cleaning", "institutional_cleaning", "office_cleaning")
    else -> emptySet()
}

@Composable
fun NettioBookServiceDialog(
    categoryName: String,
    onDismiss: () -> Unit,
    onBookingCreated: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var options by remember { mutableStateOf(emptyList<NettioBookableSelection>()) }
    var selected by remember { mutableStateOf<NettioBookableSelection?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    var quantity by rememberSaveable { mutableStateOf("1") }
    var address by rememberSaveable { mutableStateOf("") }
    var notes by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var provider by rememberSaveable { mutableStateOf("notchpay") }
    var paymentReference by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(categoryName) {
        loading = true
        error = ""
        try {
            val services = NettioApi.services(context)
            val areas = NettioApi.areas(context)
            val prices = NettioApi.pricing(context)
            val divisions = divisionsForCategory(categoryName)
            val found = prices.mapNotNull { price ->
                val service = services.firstOrNull {
                    it.slug == price.slug && it.division in divisions
                } ?: return@mapNotNull null
                val area = areas.firstOrNull {
                    it.city.equals(price.city, true) &&
                        it.neighborhood.equals(price.neighborhood, true)
                } ?: return@mapNotNull null
                NettioBookableSelection(
                    serviceId = service.id,
                    areaId = area.id,
                    serviceName = service.nameEn,
                    areaName = area.neighborhood + ", " + area.city,
                    unit = price.unit,
                    unitPrice = price.unitPriceXaf,
                    minimumFee = price.minFeeXaf
                )
            }
            options = found
            selected = found.firstOrNull()
        } catch (cause: Exception) {
            error = cause.message ?: "Unable to load live availability."
        } finally {
            loading = false
        }
    }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Book a service", fontWeight = FontWeight.Bold, color = BookInk) },
        text = {
            Column(
                Modifier.fillMaxWidth().heightIn(max = 500.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(9.dp)
            ) {
                Text(categoryName, color = BookEmerald, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    "Only services with a published price in an enabled neighborhood can be booked. A request is not confirmed until a verified provider accepts it.",
                    color = BookMuted, fontSize = 11.sp, lineHeight = 16.sp
                )
                if (loading) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("Checking availability and prices…", fontSize = 12.sp, color = BookMuted)
                    }
                }
                if (!loading && options.isEmpty() && error.isBlank()) {
                    Surface(color = Color(0xFFFFF3E6), shape = RoundedCornerShape(12.dp)) {
                        Column(Modifier.fillMaxWidth().padding(12.dp)) {
                            Text("Booking is not open here yet.", color = BookInk, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                "There is no active neighborhood with a published price for this service. No request or payment has been created.",
                                color = BookMuted, fontSize = 11.sp, lineHeight = 16.sp
                            )
                        }
                    }
                }
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
                options.forEach { option ->
                    val active = selected == option
                    Surface(
                        onClick = { if (!busy && paymentReference == null) selected = option },
                        color = if (active) BookMint else BookCanvas,
                        shape = RoundedCornerShape(12.dp),
                        border = if (active) BorderStroke(1.dp, BookEmerald) else null
                    ) {
                        Row(Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(option.serviceName, fontSize = 12.sp, color = BookInk, fontWeight = FontWeight.SemiBold)
                                Text(option.areaName, fontSize = 10.sp, color = BookMuted)
                                Text(
                                    "From " + String.format("%,d", maxOf(option.unitPrice, option.minimumFee)) + " FCFA",
                                    fontSize = 10.sp, color = BookEmerald, fontWeight = FontWeight.Bold
                                )
                            }
                            RadioButton(selected = active, onClick = { if (!busy && paymentReference == null) selected = option })
                        }
                    }
                }
                if (options.isNotEmpty()) {
                    OutlinedTextField(
                        value = quantity,
                        onValueChange = { quantity = it.filter { ch -> ch.isDigit() || ch == '.' }.take(8) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Quantity / units") },
                        supportingText = { Text("Unit: " + (selected?.unit ?: "unit")) }
                    )
                    OutlinedTextField(
                        value = address,
                        onValueChange = { address = it },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2,
                        maxLines = 3,
                        label = { Text("Exact service address") }
                    )
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it.take(1000) },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2,
                        maxLines = 3,
                        label = { Text("Instructions (optional)") }
                    )
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it.trim() },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Email for payment receipt") }
                    )
                    Text("Payment provider", color = BookInk, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = provider == "notchpay", onClick = { provider = "notchpay" })
                        Text("NotchPay", color = BookInk, fontSize = 12.sp)
                        Spacer(Modifier.width(10.dp))
                        RadioButton(selected = provider == "saspay", onClick = { provider = "saspay" })
                        Text("SasPay", color = BookInk, fontSize = 12.sp)
                    }
                    paymentReference?.let { Text("Booking created. Payment reference: " + it, color = BookEmerald, fontSize = 11.sp) }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && !loading && options.isNotEmpty(),
                onClick = {
                    if (busy) return@Button
                    val option = selected
                    val units = quantity.toDoubleOrNull()
                    val emailValid = email.matches(Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))
                    if (option == null || units == null || units <= 0.0 ||
                        address.trim().length < 5 || !emailValid) {
                        error = "Enter a valid quantity, exact address and email."
                        return@Button
                    }
                    busy = true
                    error = ""
                    scope.launch {
                        try {
                            val reference = paymentReference ?: NettioApi.createBooking(
                                context, option.serviceId, option.areaId, units,
                                address, notes, provider, email,
                                java.util.UUID.randomUUID().toString()
                            ).also { paymentReference = it }
                            val checkout = NettioApi.createCheckout(context, reference, email)
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(checkout)))
                            onBookingCreated()
                        } catch (cause: Exception) {
                            error = cause.message ?: "Booking or payment checkout could not be completed."
                        } finally {
                            busy = false
                        }
                    }
                }
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                else Text(if (paymentReference == null) "Continue to payment" else "Retry payment")
            }
        },
        dismissButton = { TextButton(onClick = { if (!busy) onDismiss() }, enabled = !busy) { Text("Cancel") } },
        shape = RoundedCornerShape(22.dp),
        containerColor = BookWhite
    )
}
