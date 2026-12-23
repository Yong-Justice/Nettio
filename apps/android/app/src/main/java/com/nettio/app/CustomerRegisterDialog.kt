package com.nettio.app

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

@Composable
fun NettioCustomerRegisterDialog(
    onDismiss: () -> Unit,
    onRegistered: (NettioCustomer) -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    var stage by rememberSaveable { mutableIntStateOf(0) }
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var city by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var confirmPassword by rememberSaveable { mutableStateOf("") }
    var verificationToken by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Create your Nettio account", fontWeight = androidx.compose.ui.text.font.FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text(
                    when (stage) {
                        0 -> "Your email is your account login. Phone number is optional."
                        1 -> "Enter the six-digit code we sent to $email."
                        else -> "Create a secure password with at least 14 characters."
                    },
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (stage == 0) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it.take(120) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Full name") }
                    )
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it.take(254).trimStart() },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Email address") },
                        placeholder = { Text("you@example.com") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                    )
                    OutlinedTextField(
                        value = city,
                        onValueChange = { city = it.take(100) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("City") },
                        placeholder = { Text("e.g. Douala, Bafoussam, Yaoundé") }
                    )
                    OutlinedTextField(
                        value = phone,
                        onValueChange = { phone = it.take(18) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Phone number (optional)") },
                        placeholder = { Text("+237 6XX XXX XXX") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                    )
                }
                if (stage == 1) {
                    OutlinedTextField(
                        value = code,
                        onValueChange = { code = it.filter(Char::isDigit).take(6) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Email verification code") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                    )
                }
                if (stage == 2) {
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it.take(128) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Password (14 characters minimum)") },
                        visualTransformation = PasswordVisualTransformation()
                    )
                    OutlinedTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it.take(128) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text("Confirm password") },
                        visualTransformation = PasswordVisualTransformation()
                    )
                }
                if (error.isNotBlank()) {
                    Text(error, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && when (stage) {
                    0 -> name.trim().length >= 2 && email.contains("@") && city.trim().length >= 2 &&
                        (phone.isBlank() || phone.trim().replace(" ", "").matches(Regex("^\\+237[26][0-9]{8}$")))
                    1 -> code.length == 6
                    else -> password.length >= 14 && password == confirmPassword
                },
                onClick = {
                    if (busy) return@Button
                    busy = true
                    error = ""
                    scope.launch {
                        try {
                            when (stage) {
                                0 -> {
                                    NettioApi.requestSignupOtp(context, email)
                                    stage = 1
                                }
                                1 -> {
                                    verificationToken = NettioApi.verifySignupOtp(context, email, code, name)
                                    stage = 2
                                }
                                else -> {
                                    val token = verificationToken
                                        ?: throw IllegalStateException("Verify your email address again.")
                                    val customer = NettioApi.register(
                                        context, name, email, city, phone, password, token
                                    )
                                    onRegistered(customer)
                                }
                            }
                        } catch (cause: Exception) {
                            error = cause.message ?: "Registration could not be completed."
                        } finally {
                            busy = false
                        }
                    }
                }
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                else Text(
                    when (stage) {
                        0 -> "Send email code"
                        1 -> "Verify email"
                        else -> "Create account"
                    }
                )
            }
        },
        dismissButton = {
            Row {
                if (stage > 0) {
                    TextButton(onClick = { if (!busy) { stage--; error = "" } }, enabled = !busy) {
                        Text("Back")
                    }
                }
                TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") }
            }
        },
        shape = RoundedCornerShape(22.dp),
        containerColor = MaterialTheme.colorScheme.surface
    )
}
