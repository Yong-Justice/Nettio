package com.nettio.app

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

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
    tickets: List<NettioSupportTicket>,
    loading: Boolean,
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
        "agent" to "Field agent",
        "product" to "Products",
        "waste" to "Waste collection",
        "laundry" to "Laundry",
        "rental" to "Equipment rental",
        "safety" to "Safety",
        "other" to "Other"
    )
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Help & support", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                Modifier.fillMaxWidth().heightIn(max = 500.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(9.dp)
            ) {
                Text("Your recent requests and messages to the Nettio team.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 11.sp, lineHeight = 16.sp)
                when {
                    loading -> LinearProgressIndicator(Modifier.fillMaxWidth())
                    tickets.isEmpty() -> Text("You have not contacted support yet.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 11.sp)
                    else -> {
                        Text("Recent requests", color = MaterialTheme.colorScheme.onSurface, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        tickets.take(4).forEach { ticket ->
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(13.dp)
                            ) {
                                Column(Modifier.fillMaxWidth().padding(11.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                                        Text(ticket.reference, Modifier.weight(1f), color = MaterialTheme.colorScheme.primary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                        Text(ticket.status.replace('_', ' ').replaceFirstChar { it.uppercase() }, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 9.sp, fontWeight = FontWeight.SemiBold)
                                    }
                                    Text(ticket.subject, color = MaterialTheme.colorScheme.onSurface, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    if (ticket.lastMessage.isNotBlank()) {
                                        Text(ticket.lastMessage.take(150), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp, lineHeight = 14.sp, maxLines = 3)
                                    }
                                    if (ticket.updatedAt.isNotBlank()) {
                                        Text(ticket.updatedAt.replace('T', ' ').take(16), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 9.sp)
                                    }
                                }
                            }
                        }
                    }
                }
                HorizontalDivider()
                Text("Create a new request", color = MaterialTheme.colorScheme.onSurface, fontSize = 12.sp, fontWeight = FontWeight.Bold)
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
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text("Close") } },
        shape = RoundedCornerShape(22.dp)
    )
}

@Composable
fun AppPreferencesDialog(
    notificationsEnabled: Boolean,
    onDismiss: () -> Unit,
    onSave: (Boolean) -> Unit
) {
    var enabled by remember(notificationsEnabled) { mutableStateOf(notificationsEnabled) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("App preferences", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Show the updates shortcut", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        Text("Show or hide the notifications button on Home.", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = enabled, onCheckedChange = { enabled = it })
                }
                Text("Nettio currently uses English for the customer app.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp)
            }
        },
        confirmButton = { Button(onClick = { onSave(enabled) }) { Text("Save preferences") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        shape = RoundedCornerShape(22.dp)
    )
}


@Composable
fun PasswordResetDialog(
    onDismiss: () -> Unit,
    onResetComplete: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var step by remember { mutableIntStateOf(0) }
    var email by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var verificationToken by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Reset your password", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    when (step) {
                        0 -> "Enter the email address linked to your Nettio account."
                        1 -> "Enter the verification code sent to $email."
                        else -> "Choose a new password. Your other active sessions will be signed out."
                    },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = 11.sp,
                    lineHeight = 16.sp
                )
                if (step == 0) {
                    OutlinedTextField(
                        email, { email = it.take(254).trimStart() },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Email address") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                    )
                }
                if (step == 1) {
                    OutlinedTextField(
                        code, { code = it.filter(Char::isDigit).take(6) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Six-digit code") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                    )
                }
                if (step == 2) {
                    OutlinedTextField(
                        password, { password = it.take(128) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("New password (14 characters minimum)") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation()
                    )
                    OutlinedTextField(
                        confirmation, { confirmation = it.take(128) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Confirm new password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation()
                    )
                }
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && when (step) {
                    0 -> email.contains("@")
                    1 -> code.length == 6
                    else -> password.length >= 14 && password == confirmation
                },
                onClick = {
                    if (busy) return@Button
                    busy = true
                    error = ""
                    scope.launch {
                        try {
                            when (step) {
                                0 -> {
                                    NettioApi.requestPasswordResetOtp(context, email)
                                    step = 1
                                }
                                1 -> {
                                    verificationToken = NettioApi.verifyPasswordResetOtp(context, email, code)
                                    step = 2
                                }
                                else -> {
                                    val token = verificationToken ?: throw IllegalStateException("Verify your email address again.")
                                    NettioApi.resetCustomerPassword(context, email, password, token)
                                    onResetComplete()
                                }
                            }
                        } catch (cause: Exception) {
                            error = cause.message ?: "Password reset could not be completed."
                        } finally {
                            busy = false
                        }
                    }
                }
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                else Text(when (step) { 0 -> "Send verification code"; 1 -> "Verify email"; else -> "Reset password" })
            }
        },
        dismissButton = {
            Row {
                if (step > 0) TextButton(onClick = { if (!busy) { step--; error = "" } }, enabled = !busy) { Text("Back") }
                TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") }
            }
        },
        shape = RoundedCornerShape(22.dp)
    )
}
