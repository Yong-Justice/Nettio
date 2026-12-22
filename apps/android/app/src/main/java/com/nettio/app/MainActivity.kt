package com.nettio.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

val Forest = Color(0xFF105D3D); val Green = Color(0xFF168A55); val Lime = Color(0xFFB7DB58); val Mint = Color(0xFFEBF7EF)

class Division(val name: String, val line: String, val icon: Int, val services: List<String>)
val divisions = listOf(
  Division("Waste collection", "Keep your surroundings clean", R.drawable.ic_bin, listOf("Monthly subscription", "One-time pickup")),
  Division("Home cleaning", "We take care of your home", R.drawable.ic_logo, listOf("Regular cleaning", "Deep cleaning", "Move-in or move-out", "Yard cleaning")),
  Division("Office cleaning", "For workplaces", R.drawable.ic_office, listOf("Office cleaning", "Shop or restaurant", "Cleaning contract")),
  Division("Specialist cleaning", "Sofas, carpets, mattresses", R.drawable.ic_sparkle, listOf("Sofa", "Carpet", "Mattress", "Curtains")),
  Division("Laundry", "We collect, clean, deliver", R.drawable.ic_shirt, listOf("Shirt", "Trousers", "Dress", "Boubou", "Bedsheet", "Blanket")),
  Division("Equipment rental", "Tools for big jobs", R.drawable.ic_tool, listOf("Vacuum cleaner", "Pressure washer", "Carpet extractor", "Floor polisher")),
  Division("Products", "Bins, bags and supplies", R.drawable.ic_bag, listOf("Dustbins", "Garbage bags", "Cleaning supplies")),
  Division("Contracts", "For institutions", R.drawable.ic_doc, listOf("Schools", "Hotels", "Markets and estates")),
)

class MainActivity : ComponentActivity() {
  override fun onCreate(s: Bundle?) {
    super.onCreate(s); enableEdgeToEdge()
    val prefs = getSharedPreferences("nettio", MODE_PRIVATE)
    setContent {
      val colors = if (isSystemInDarkTheme()) darkColorScheme(primary = Color(0xFF43C47A), background = Color(0xFF111B16), surface = Color(0xFF18241D), surfaceVariant = Color(0xFF213027), secondaryContainer = Color(0xFF213027))
        else lightColorScheme(primary = Green, background = Color.White, surface = Color.White, surfaceVariant = Mint, secondaryContainer = Mint)
      MaterialTheme(colors) {
        var stage by rememberSaveable { mutableStateOf("splash") }
        Surface(Modifier.fillMaxSize()) {
          Crossfade(stage, animationSpec = tween(500), label = "stage") {
            when (it) {
              "splash" -> Splash { stage = if (prefs.getBoolean("seen", false)) "main" else "intro" }
              "intro" -> Onboarding { prefs.edit().putBoolean("seen", true).apply(); stage = "main" }
              else -> Main()
            }
          }
        }
      }
    }
  }
}

@Composable fun Splash(done: () -> Unit) {
  var go by remember { mutableStateOf(false) }
  val size by animateFloatAsState(if (go) 1f else 0.2f, spring(0.45f, 110f), label = "logo")
  LaunchedEffect(Unit) { go = true; delay(2400); done() }
  Column(Modifier.fillMaxSize().background(Forest), Arrangement.Center, Alignment.CenterHorizontally) {
    Icon(painterResource(R.drawable.ic_logo), null, Modifier.size(140.dp).scale(size), tint = Color.White)
    AnimatedVisibility(go, enter = fadeIn(tween(900, 500)) + slideInVertically(tween(900, 500)) { it }) {
      Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text("Nettio", color = Color.White, fontSize = 44.sp, fontWeight = FontWeight.ExtraBold)
        Text("Clean spaces. Easy living.", color = Lime, fontSize = 18.sp)
      }
    }
  }
}

@Composable fun Art(icon: Int) {
  val y by rememberInfiniteTransition(label = "float").animateFloat(-10f, 10f, infiniteRepeatable(tween(1800), RepeatMode.Reverse), label = "y")
  Box(Modifier.size(220.dp).offset(y = y.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant), Alignment.Center) {
    Icon(painterResource(icon), null, Modifier.size(130.dp), tint = MaterialTheme.colorScheme.primary)
  }
}

@Composable fun Onboarding(done: () -> Unit) {
  val pages = listOf(
    Triple(R.drawable.ic_bin, "A cleaner home starts here", "Manage waste collection and keep your surroundings clean."),
    Triple(R.drawable.ic_shirt, "Cleaning made convenient", "Home, office and laundry services when you need them."),
    Triple(R.drawable.ic_pin, "Build cleaner communities", "Follow your services and report problems around you."))
  val pager = rememberPagerState { pages.size }
  val scope = rememberCoroutineScope()
  Column(Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
    TextButton(done, Modifier.align(Alignment.End)) { Text("Skip") }
    HorizontalPager(pager, Modifier.weight(1f)) { i ->
      Column(Modifier.fillMaxSize(), Arrangement.Center, Alignment.CenterHorizontally) {
        Art(pages[i].first); Spacer(Modifier.height(40.dp))
        Text(pages[i].second, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
        Spacer(Modifier.height(12.dp)); Text(pages[i].third, textAlign = TextAlign.Center)
      }
    }
    Row(Modifier.padding(20.dp), Arrangement.spacedBy(8.dp)) {
      repeat(pages.size) { i ->
        val w by animateDpAsState(if (i == pager.currentPage) 28.dp else 8.dp, label = "dot")
        Box(Modifier.size(w, 8.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary))
      }
    }
    val last = pager.currentPage == pages.lastIndex
    Button({ if (last) done() else scope.launch { pager.animateScrollToPage(pager.currentPage + 1) } }, Modifier.fillMaxWidth().height(54.dp)) { Text(if (last) "Get started" else "Continue") }
  }
}

@Composable fun Tile(d: Division, onClick: () -> Unit) {
  ListItem(headlineContent = { Text(d.name, fontWeight = FontWeight.Bold) }, supportingContent = { Text(d.line) },
    leadingContent = { Icon(painterResource(d.icon), null, Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary) },
    modifier = Modifier.padding(vertical = 4.dp).clip(RoundedCornerShape(18.dp)).clickable(onClick = onClick),
    colors = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceVariant))
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Main() {
  var tab by rememberSaveable { mutableIntStateOf(0) }
  var open by remember { mutableStateOf<Int?>(null) }
  val counts = remember { mutableStateMapOf<String, Int>() }
  val tabs = listOf("Home" to Icons.Default.Home, "Services" to Icons.Default.Menu, "Activity" to Icons.Default.DateRange, "Reports" to Icons.Default.LocationOn, "Account" to Icons.Default.Person)
  Scaffold(
    bottomBar = { NavigationBar { tabs.forEachIndexed { i, t -> NavigationBarItem(tab == i, { tab = i }, { Icon(t.second, null) }, label = { Text(t.first, maxLines = 1) }) } } },
    floatingActionButton = { if (tab < 2) ExtendedFloatingActionButton(onClick = { open = -1 }, icon = { Icon(Icons.Default.Add, null) }, text = { Text("Book a service") }) }
  ) { pad ->
    AnimatedContent(tab, Modifier.padding(pad), transitionSpec = { (fadeIn() + slideInVertically { it / 12 }) togetherWith fadeOut() }, label = "tab") { t ->
      LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(20.dp, 20.dp, 20.dp, 96.dp)) {
        item { Text(if (t == 0) "Good to see you" else tabs[t].first, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.ExtraBold); Spacer(Modifier.height(16.dp)) }
        if (t < 2) items(if (t == 0) 4 else divisions.size) { i -> val idx = if (t == 0) listOf(0, 1, 4, 6)[i] else i; Tile(divisions[idx]) { open = idx } }
        else item {
          Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Art(listOf(R.drawable.ic_doc, R.drawable.ic_pin, R.drawable.ic_logo)[t - 2]); Spacer(Modifier.height(24.dp))
            Text(listOf("Your bookings will appear here once online booking opens.", "Environmental reporting opens in a coming version.", "Accounts open in a coming version.")[t - 2], textAlign = TextAlign.Center)
          }
        }
      }
    }
  }
  open?.let { n ->
    ModalBottomSheet({ open = null }) {
      LazyColumn(contentPadding = PaddingValues(20.dp, 0.dp, 20.dp, 32.dp)) {
        if (n < 0) items(divisions.size) { i -> Tile(divisions[i]) { open = i } }
        else {
          val d = divisions[n]
          item { Text(d.name, style = MaterialTheme.typography.headlineSmall); Text("Preview: ordering is not open yet.") }
          items(d.services.size) { i ->
            val s = d.services[i]; val c = counts[s] ?: 0
            ListItem(headlineContent = { Text(s) }, trailingContent = {
              if (n == 4) { Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton({ if (c > 0) counts[s] = c - 1 }) { Text("−", fontSize = 22.sp) }
                AnimatedContent(c, label = "count") { Text("$it") }
                TextButton({ counts[s] = c + 1 }) { Text("+", fontSize = 22.sp) }
              } }
            })
          }
          if (n == 4) item { Text("${divisions[4].services.sumOf { counts[it] ?: 0 }} items selected", fontWeight = FontWeight.Bold) }
        }
      }
    }
  }
}
