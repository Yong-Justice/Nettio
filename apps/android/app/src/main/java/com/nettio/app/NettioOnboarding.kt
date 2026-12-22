package com.nettio.app

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private data class OnboardingService(
    val title: String,
    val subtitle: String,
    val emoji: String,
    val tint: Color,
    val soft: Color
)

private val onboardingServices = listOf(
    OnboardingService("Home cleaning", "A fresher home", "🧹", Color(0xFF25856B), Color(0xFFE6F3EE)),
    OnboardingService("Office cleaning", "Workspaces and shops", "🏢", Color(0xFF477FC2), Color(0xFFE9F0FA)),
    OnboardingService("Laundry", "Wash, iron and return", "👕", Color(0xFF8C6AB9), Color(0xFFF1EBF8)),
    OnboardingService("Waste collection", "One-off or recurring", "♻️", Color(0xFFBE843C), Color(0xFFFAF0E2)),
    OnboardingService("Specialist cleaning", "Sofas, carpets and more", "✨", Color(0xFFC66D78), Color(0xFFF9EAEC)),
    OnboardingService("Equipment rental", "Tools when you need them", "🧰", Color(0xFF3D9295), Color(0xFFE5F2F2)),
    OnboardingService("Cleaning supplies", "Useful everyday products", "🧴", Color(0xFF687DC0), Color(0xFFEBEEF9)),
    OnboardingService("Business services", "Events and contracts", "🏬", Color(0xFF6B8960), Color(0xFFEDF2E8))
)

private val onboardingCities = listOf(
    "Douala", "Yaoundé", "Bafoussam", "Bamenda",
    "Limbe", "Kribi", "Garoua", "Bertoua"
)

@Composable
fun NettioWelcome(
    onComplete: (List<String>, String, String, String, Boolean) -> Unit
) {
    var step by remember { mutableIntStateOf(0) }
    var selectedServices by remember { mutableStateOf(setOf("Home cleaning", "Waste collection")) }
    var customerType by remember { mutableStateOf("Home") }
    var city by remember { mutableStateOf("Douala") }
    var frequency by remember { mutableStateOf("As needed") }

    val totalSteps = 4
    val scroll = rememberScrollState()

    Column(
        Modifier.fillMaxSize().background(Color(0xFFF7F8F6)).padding(horizontal = 22.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("NETTIO", color = Color(0xFF176C54), fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 2.sp)
                Spacer(Modifier.weight(1f))
                if (step > 0) {
                    TextButton(onClick = { onComplete(selectedServices.toList(), city, customerType, frequency, false) }) {
                        Text("Skip", color = Color(0xFF718078), fontSize = 12.sp)
                    }
                }
            }
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(totalSteps) { index ->
                    val active = index <= step
                    Box(
                        Modifier.weight(1f).height(4.dp).clip(CircleShape)
                            .background(if (active) Color(0xFF1C8264) else Color(0xFFE1E7E2))
                    )
                }
            }
        }

        AnimatedContent(
            targetState = step,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            transitionSpec = {
                (fadeIn(tween(220)) + slideInHorizontally(tween(260)) { it / 12 }) togetherWith
                    (fadeOut(tween(150)) + slideOutHorizontally(tween(220)) { -it / 12 })
            },
            label = "nettio-onboarding"
        ) { page ->
            Column(
                Modifier.fillMaxSize().verticalScroll(scroll),
                verticalArrangement = Arrangement.Center
            ) {
                when (page) {
                    0 -> {
                        OnboardingIllustration()
                        Spacer(Modifier.height(22.dp))
                        Text("A better way to care for your space.", color = Color(0xFF172B25), fontSize = 29.sp, lineHeight = 35.sp, fontWeight = FontWeight.ExtraBold)
                        Spacer(Modifier.height(10.dp))
                        Text("Book trusted independent partners for cleaning, laundry, waste collection, equipment and more.", color = Color(0xFF718078), fontSize = 14.sp, lineHeight = 22.sp)
                        Spacer(Modifier.height(18.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            IntroPill("Easy booking", Color(0xFFE6F3EE), Color(0xFF176C54))
                            IntroPill("Local partners", Color(0xFFE9F0FA), Color(0xFF477FC2))
                            IntroPill("One place", Color(0xFFF9EAEC), Color(0xFFC66D78))
                        }
                    }
                    1 -> {
                        Text("What can Nettio help you with?", color = Color(0xFF172B25), fontSize = 27.sp, lineHeight = 33.sp, fontWeight = FontWeight.ExtraBold)
                        Spacer(Modifier.height(7.dp))
                        Text("Choose as many as you like. You can change these any time.", color = Color(0xFF718078), fontSize = 13.sp, lineHeight = 19.sp)
                        Spacer(Modifier.height(18.dp))
                        onboardingServices.chunked(2).forEach { pair ->
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                pair.forEach { item ->
                                    val selected = item.title in selectedServices
                                    Surface(
                                        modifier = Modifier.weight(1f).clickable {
                                            selectedServices = if (selected) selectedServices - item.title else selectedServices + item.title
                                        },
                                        shape = RoundedCornerShape(18.dp),
                                        color = if (selected) item.soft else Color.White,
                                        border = androidx.compose.foundation.BorderStroke(
                                            if (selected) 1.5.dp else 1.dp,
                                            if (selected) item.tint else Color(0xFFE8ECE8)
                                        ),
                                        shadowElevation = if (selected) 1.dp else 0.dp
                                    ) {
                                        Column(Modifier.padding(13.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Text(item.emoji, fontSize = 23.sp)
                                                Spacer(Modifier.weight(1f))
                                                if (selected) Text("✓", color = item.tint, fontWeight = FontWeight.Bold)
                                            }
                                            Text(item.title, color = Color(0xFF20312A), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                            Text(item.subtitle, color = Color(0xFF718078), fontSize = 10.sp, lineHeight = 14.sp)
                                        }
                                    }
                                }
                            }
                            Spacer(Modifier.height(9.dp))
                        }
                    }
                    2 -> {
                        Text("Who are we helping?", color = Color(0xFF172B25), fontSize = 27.sp, lineHeight = 33.sp, fontWeight = FontWeight.ExtraBold)
                        Spacer(Modifier.height(7.dp))
                        Text("This helps us make your home screen more relevant.", color = Color(0xFF718078), fontSize = 13.sp)
                        Spacer(Modifier.height(22.dp))
                        listOf(
                            Triple("Home", "For your home and everyday needs", "🏡"),
                            Triple("Business", "For offices, shops and institutions", "🏬"),
                            Triple("Both", "I need services at home and work", "✨")
                        ).forEach { (title, subtitle, emoji) ->
                            val selected = customerType == title
                            Surface(
                                modifier = Modifier.fillMaxWidth().padding(bottom = 11.dp).clickable { customerType = title },
                                shape = RoundedCornerShape(20.dp),
                                color = if (selected) Color(0xFFE8F3ED) else Color.White,
                                border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) Color(0xFF25856B) else Color(0xFFE8ECE8))
                            ) {
                                Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text(emoji, fontSize = 28.sp)
                                    Spacer(Modifier.width(14.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(title, color = Color(0xFF20312A), fontSize = 15.sp, fontWeight = FontWeight.Bold)
                                        Text(subtitle, color = Color(0xFF718078), fontSize = 11.sp)
                                    }
                                    RadioButton(selected = selected, onClick = { customerType = title })
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Text("How often do you expect to need services?", color = Color(0xFF20312A), fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Once in a while", "As needed", "Regularly").forEach { label ->
                                val active = frequency == label
                                Surface(
                                    modifier = Modifier.weight(1f).clickable { frequency = label },
                                    shape = RoundedCornerShape(13.dp),
                                    color = if (active) Color(0xFFE9F0FA) else Color.White,
                                    border = androidx.compose.foundation.BorderStroke(1.dp, if (active) Color(0xFF477FC2) else Color(0xFFE8ECE8))
                                ) {
                                    Text(label, Modifier.padding(horizontal = 6.dp, vertical = 12.dp), color = Color(0xFF304C70), fontSize = 10.sp, textAlign = TextAlign.Center, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }
                    else -> {
                        Text("Where should we start?", color = Color(0xFF172B25), fontSize = 27.sp, lineHeight = 33.sp, fontWeight = FontWeight.ExtraBold)
                        Spacer(Modifier.height(7.dp))
                        Text("Choose your city. We'll use it to show services and partners available in your area.", color = Color(0xFF718078), fontSize = 13.sp, lineHeight = 20.sp)
                        Spacer(Modifier.height(22.dp))
                        onboardingCities.chunked(2).forEach { pair ->
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                pair.forEach { item ->
                                    val selected = city == item
                                    Surface(
                                        modifier = Modifier.weight(1f).clickable { city = item },
                                        shape = RoundedCornerShape(16.dp),
                                        color = if (selected) Color(0xFFE6F3EE) else Color.White,
                                        border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) Color(0xFF25856B) else Color(0xFFE8ECE8))
                                    ) {
                                        Row(Modifier.padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Text("📍", fontSize = 16.sp)
                                            Spacer(Modifier.width(8.dp))
                                            Text(item, Modifier.weight(1f), color = Color(0xFF20312A), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                            if (selected) Text("✓", color = Color(0xFF25856B), fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                            Spacer(Modifier.height(10.dp))
                        }
                        Spacer(Modifier.height(12.dp))
                        Surface(color = Color(0xFFEAF0FA), shape = RoundedCornerShape(18.dp)) {
                            Row(Modifier.padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text("💡", fontSize = 21.sp)
                                Spacer(Modifier.width(10.dp))
                                Text("Your exact neighbourhood can be selected when you book a service.", color = Color(0xFF4D6684), fontSize = 11.sp, lineHeight = 16.sp)
                            }
                        }
                    }
                }
            }
        }

        Column {
            if (step < 3) {
                Button(
                    onClick = { step++ },
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                    shape = RoundedCornerShape(17.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF176C54))
                ) {
                    Text(if (step == 0) "Personalise my Nettio" else "Continue", fontSize = 15.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.width(9.dp))
                    Text("→", fontSize = 18.sp)
                }
                if (step > 0) {
                    TextButton(onClick = { step-- }, modifier = Modifier.fillMaxWidth()) {
                        Text("Back", color = Color(0xFF718078))
                    }
                }
            } else {
                Button(
                    onClick = { onComplete(selectedServices.toList(), city, customerType, frequency, true) },
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                    shape = RoundedCornerShape(17.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF176C54))
                ) {
                    Text("Create my account", fontSize = 15.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.width(9.dp))
                    Text("→", fontSize = 18.sp)
                }
                TextButton(
                    onClick = { onComplete(selectedServices.toList(), city, customerType, frequency, false) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Explore Nettio first", color = Color(0xFF718078))
                }
                TextButton(onClick = { step-- }, modifier = Modifier.fillMaxWidth()) {
                    Text("Back", color = Color(0xFF718078))
                }
            }
        }
    }
}

@Composable
private fun IntroPill(text: String, background: Color, foreground: Color) {
    Surface(color = background, shape = RoundedCornerShape(30.dp)) {
        Text(text, Modifier.padding(horizontal = 10.dp, vertical = 7.dp), color = foreground, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun OnboardingIllustration() {
    Box(
        Modifier.fillMaxWidth().height(270.dp).clip(RoundedCornerShape(30.dp))
            .background(Color(0xFFEAF2EE)),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height
            drawCircle(Color(0xFFDCEBE4), radius = w * 0.30f, center = Offset(w * 0.5f, h * 0.5f))
            drawCircle(Color(0xFFE5EDF8), radius = w * 0.20f, center = Offset(w * 0.76f, h * 0.27f))
            drawRoundRect(Color(0xFFFFFFFF), topLeft = Offset(w * 0.20f, h * 0.42f), size = Size(w * 0.60f, h * 0.40f), cornerRadius = androidx.compose.ui.geometry.CornerRadius(24f))
            val roof = Path().apply {
                moveTo(w * 0.16f, h * 0.44f)
                lineTo(w * 0.50f, h * 0.17f)
                lineTo(w * 0.84f, h * 0.44f)
                close()
            }
            drawPath(roof, Color(0xFF2B8065))
            drawRoundRect(Color(0xFFE8F1FC), Offset(w * 0.29f, h * 0.52f), Size(w * 0.17f, h * 0.15f), androidx.compose.ui.geometry.CornerRadius(12f))
            drawRoundRect(Color(0xFFE8F1FC), Offset(w * 0.54f, h * 0.52f), Size(w * 0.17f, h * 0.15f), androidx.compose.ui.geometry.CornerRadius(12f))
            drawRoundRect(Color(0xFFDAA76C), Offset(w * 0.44f, h * 0.66f), Size(w * 0.13f, h * 0.16f), androidx.compose.ui.geometry.CornerRadius(7f))
            drawCircle(Color(0xFFF1C6A5), radius = w * 0.046f, center = Offset(w * 0.80f, h * 0.66f))
            drawRoundRect(Color(0xFF477FC2), Offset(w * 0.755f, h * 0.71f), Size(w * 0.09f, h * 0.17f), androidx.compose.ui.geometry.CornerRadius(14f))
            drawCircle(Color(0xFF2D8A69), radius = w * 0.065f, center = Offset(w * 0.14f, h * 0.72f))
            drawRoundRect(Color(0xFF2D8A69), Offset(w * 0.105f, h * 0.76f), Size(w * 0.07f, h * 0.12f), androidx.compose.ui.geometry.CornerRadius(10f))
            drawCircle(Color(0xFFDAA76C), radius = w * 0.028f, center = Offset(w * 0.29f, h * 0.29f))
            drawCircle(Color(0xFFC66D78), radius = w * 0.024f, center = Offset(w * 0.70f, h * 0.42f))
            drawCircle(Color(0xFF477FC2), radius = w * 0.018f, center = Offset(w * 0.87f, h * 0.79f))
            drawLine(Color(0xFFB9CFC3), Offset(w * 0.11f, h * 0.89f), Offset(w * 0.88f, h * 0.89f), strokeWidth = 3f)
        }
        Surface(
            Modifier.align(Alignment.TopEnd).padding(18.dp),
            color = Color.White, shape = CircleShape, shadowElevation = 4.dp
        ) {
            Text("✦", Modifier.padding(horizontal = 13.dp, vertical = 9.dp), color = Color(0xFFBE843C), fontSize = 19.sp)
        }
        Surface(
            Modifier.align(Alignment.BottomStart).padding(17.dp),
            color = Color.White, shape = RoundedCornerShape(14.dp), shadowElevation = 3.dp
        ) {
            Row(Modifier.padding(horizontal = 12.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("✓", color = Color(0xFF25856B), fontWeight = FontWeight.Bold)
                Spacer(Modifier.width(7.dp))
                Text("A little easier, every day", color = Color(0xFF30443B), fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}
