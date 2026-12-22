package com.nettio.app

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun CustomerProfileDialog(
    email: String,
    initialName: String,
    initialCity: String,
    initialPhone: String,
    busy: Boolean,
    error: String,
    onDismiss: () -> Unit,
    onSave: (String, String, String) -> Unit
) {
    var name by remember(initialName) { mutableStateOf(initialName) }
    var city by remember(initialCity) { mutableStateOf(initialCity) }
    var phone by remember(initialPhone) { mutableStateOf(initialPhone) }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Personal details", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(email, {}, modifier = Modifier.fillMaxWidth(), label = { Text("Email address") }, singleLine = true, readOnly = true)
                OutlinedTextField(name, { name = it.take(120) }, modifier = Modifier.fillMaxWidth(), label = { Text("Full name") }, singleLine = true)
                OutlinedTextField(city, { city = it.take(100) }, modifier = Modifier.fillMaxWidth(), label = { Text("City") }, singleLine = true)
                OutlinedTextField(
                    phone, { phone = it.take(18) }, modifier = Modifier.fillMaxWidth(),
                    label = { Text("Phone number (optional)") }, placeholder = { Text("+237 6XX XXX XXX") },
                    singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )
                Text("Your email is your login address. To change it, email verification is required.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp, lineHeight = 15.sp)
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(name.trim(), city.trim(), phone.trim()) },
                enabled = !busy && name.trim().length >= 2 && city.trim().length >= 2
            ) { if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp) else Text("Save changes") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") } },
        shape = RoundedCornerShape(22.dp)
    )
}

@Composable
fun SupportTicketDialog(
    busy: Boolean,
    error: String,
    onDismiss: () -> Unit,
    onSubmit: (String, String, String) -> Unit
) {
    var category by remember { mutableStateOf("other") }
    var subject by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    val categories = listOf(
        "booking" to "Booking",
        "payment" to "Payment",
        "partner" to "Service partner",
        "waste" to "Waste collection",
        "laundry" to "Laundry",
        "rental" to "Equipment rental",
        "safety" to "Safety",
        "other" to "Other"
    )
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Contact Nettio support", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text("Create a support ticket. You can follow up with the Nettio team from your account.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 11.sp, lineHeight = 16.sp)
                categories.chunked(2).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        row.forEach { (key, label) ->
                            val selected = category == key
                            Surface(
                                modifier = Modifier.weight(1f),
                                onClick = { category = key },
                                shape = RoundedCornerShape(11.dp),
                                color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant
                            ) {
                                Text(label, Modifier.padding(9.dp), color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
                OutlinedTextField(subject, { subject = it.take(160) }, modifier = Modifier.fillMaxWidth(), label = { Text("Subject") }, singleLine = true)
                OutlinedTextField(message, { message = it.take(5000) }, modifier = Modifier.fillMaxWidth(), label = { Text("How can we help?") }, minLines = 3)
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
            }
        },
        confirmButton = {
            Button(onClick = { onSubmit(category, subject.trim(), message.trim()) }, enabled = !busy && subject.trim().length >= 4 && message.trim().length >= 10) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp) else Text("Send request")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") } },
        shape = RoundedCornerShape(22.dp)
    )
}

@Composable
fun AppPreferencesDialog(
    language: String,
    notificationsEnabled: Boolean,
    onDismiss: () -> Unit,
    onSave: (String, Boolean) -> Unit
) {
    var selectedLanguage by remember(language) { mutableStateOf(language) }
    var enabled by remember(notificationsEnabled) { mutableStateOf(notificationsEnabled) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("App preferences", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
                Text("Language", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("en" to "English", "fr" to "Français").forEach { (code, label) ->
                        val active = selectedLanguage == code
                        Surface(
                            modifier = Modifier.weight(1f),
                            onClick = { selectedLanguage = code },
                            color = if (active) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text(label, Modifier.padding(12.dp), color = if (active) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                HorizontalDivider()
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Service notifications", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        Text("Booking and payment updates", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = enabled, onCheckedChange = { enabled = it })
                }
            }
        },
        confirmButton = { Button(onClick = { onSave(selectedLanguage, enabled) }) { Text("Save preferences") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        shape = RoundedCornerShape(22.dp)
    )
}
