package com.nettio.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val Forest = Color(0xFF126447)
private val Emerald = Color(0xFF16845B)
private val Ink = Color(0xFF202C27)
private val Muted = Color(0xFF7B8982)
private val Canvas = Color(0xFFF7F8F5)
private val White = Color(0xFFFFFFFF)
private val Mint = Color(0xFFE8F4EC)

private data class ServiceCategory(
    val name: String,
    val subtitle: String,
    val icon: Int,
    val tint: Color,
    val soft: Color,
    val options: List<String>
)

private val categories = listOf(
    ServiceCategory("Home cleaning", "A fresher home, without the stress", R.drawable.ic_logo, Color(0xFF16845B), Color(0xFFE5F4EA), listOf("Regular cleaning", "Deep cleaning", "Move-in or move-out", "Yard cleaning")),
    ServiceCategory("Office cleaning", "A cleaner place to work", R.drawable.ic_office, Color(0xFF4386CF), Color(0xFFE8F1FC), listOf("Office cleaning", "Shop or restaurant", "Cleaning contract")),
    ServiceCategory("Laundry", "Pickup, clean and delivery", R.drawable.ic_shirt, Color(0xFF9A73D2), Color(0xFFF1EAFB), listOf("Shirts", "Trousers", "Dresses", "Boubous", "Bedsheets", "Blankets")),
    ServiceCategory("Waste collection", "Reliable collection for your area", R.drawable.ic_bin, Color(0xFFDB8B3D), Color(0xFFFFF1E2), listOf("One-time pickup", "Recurring collection")),
    ServiceCategory("Specialist cleaning", "Care for sofas, carpets and more", R.drawable.ic_sparkle, Color(0xFFDB6B78), Color(0xFFFCEBED), listOf("Sofa cleaning", "Carpet cleaning", "Mattress cleaning", "Curtains")),
    ServiceCategory("Equipment rental", "The right tools for bigger jobs", R.drawable.ic_tool, Color(0xFF3E9F9A), Color(0xFFE4F4F2), listOf("Vacuum cleaner", "Pressure washer", "Carpet extractor", "Floor polisher")),
    ServiceCategory("Products & supplies", "Everyday cleaning essentials", R.drawable.ic_bag, Color(0xFF6F83C9), Color(0xFFEBEEFC), listOf("Dustbins", "Garbage bags", "Cleaning supplies")),
    ServiceCategory("Business contracts", "Solutions for institutions", R.drawable.ic_doc, Color(0xFF6F9572), Color(0xFFEBF3E9), listOf("Schools", "Hotels", "Markets and estates"))
)

private val tabNames = listOf("Home", "Services", "Bookings", "Green Map", "Profile")

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val prefs = getSharedPreferences("nettio", MODE_PRIVATE)
        setContent {
            val scheme = lightColorScheme(
                primary = Emerald,
                onPrimary = White,
                primaryContainer = Mint,
                onPrimaryContainer = Forest,
                secondary = Color(0xFF4386CF),
                background = Canvas,
                onBackground = Ink,
                surface = White,
                onSurface = Ink,
                surfaceVariant = Color(0xFFF0F2EF),
                onSurfaceVariant = Muted,
                outline = Color(0xFFE3E8E3)
            )
            MaterialTheme(colorScheme = scheme) {
                var showIntro by rememberSaveable { mutableStateOf(!prefs.getBoolean("seen_v2", false)) }
                var splash by rememberSaveable { mutableStateOf(true) }
                var openRegistrationAfterOnboarding by rememberSaveable { mutableStateOf(false) }
                Surface(Modifier.fillMaxSize(), color = Canvas) {
                    if (splash) NettioSplash { splash = false }
                    else if (showIntro) {
                        NettioWelcome { selectedServices, selectedCity, customerType, serviceFrequency, createAccount ->
                            prefs.edit()
                                .putBoolean("seen", true)
                                .putBoolean("seen_v2", true)
                                .putString("preferred_services", selectedServices.joinToString("|"))
                                .putString("preferred_city", selectedCity)
                                .putString("customer_type", customerType)
                                .putString("service_frequency", serviceFrequency)
                                .apply()
                            openRegistrationAfterOnboarding = createAccount
                            showIntro = false
                        }
                    } else {
                        Main(
                            openRegistrationInitially = openRegistrationAfterOnboarding,
                            onInitialRegistrationHandled = { openRegistrationAfterOnboarding = false }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NettioSplash(done: () -> Unit) {
    LaunchedEffect(Unit) {
        delay(850)
        done()
    }
    Box(
        Modifier.fillMaxSize().background(
            Brush.linearGradient(listOf(Color(0xFF0C503B), Color(0xFF178D60), Color(0xFF79B98A)))
        ),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier.size(104.dp).clip(RoundedCornerShape(32.dp)).background(White.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(painterResource(R.drawable.ic_logo), null, Modifier.size(68.dp), tint = White)
            }
            Spacer(Modifier.height(18.dp))
            Text("Nettio", color = White, fontSize = 36.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.5.sp)
            Text("Clean spaces. Easy living.", color = White.copy(alpha = 0.86f), fontSize = 14.sp)
        }
    }
}



@Composable
private fun Main(openRegistrationInitially: Boolean = false, onInitialRegistrationHandled: () -> Unit = {}) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var selectedCategory by remember { mutableStateOf<ServiceCategory?>(null) }
    var bookingCategory by remember { mutableStateOf<ServiceCategory?>(null) }
    val appPrefs = remember { context.getSharedPreferences("nettio", android.content.Context.MODE_PRIVATE) }
    var serviceArea by rememberSaveable {
        mutableStateOf(appPrefs.getString("preferred_city", "Select your area") ?: "Select your area")
    }
    val preferredServices = remember {
        appPrefs.getString("preferred_services", "").orEmpty().split("|").filter { it.isNotBlank() }
    }
    val customerTypePreference = remember { appPrefs.getString("customer_type", "Home") ?: "Home" }
    val serviceFrequencyPreference = remember { appPrefs.getString("service_frequency", "As needed") ?: "As needed" }
    var showAreaPicker by remember { mutableStateOf(false) }

    var signedIn by remember { mutableStateOf(NettioApi.hasSavedSession(context)) }
    var showLogin by remember { mutableStateOf(false) }
    var showRegister by remember { mutableStateOf(openRegistrationInitially) }
    var showPasswordReset by remember { mutableStateOf(false) }
    var showPartnerWorkspace by remember { mutableStateOf(false) }
    var loginIdentifier by rememberSaveable { mutableStateOf("") }
    var loginPassword by rememberSaveable { mutableStateOf("") }
    var loginBusy by remember { mutableStateOf(false) }
    var loginError by remember { mutableStateOf("") }
    var customerName by rememberSaveable { mutableStateOf("Nettio customer") }
    var customerEmail by rememberSaveable { mutableStateOf("") }
    var customerCity by rememberSaveable { mutableStateOf("") }
    var customerPhone by rememberSaveable { mutableStateOf("") }
    var showEditProfile by remember { mutableStateOf(false) }
    var profileBusy by remember { mutableStateOf(false) }
    var profileError by remember { mutableStateOf("") }
    var showSupport by remember { mutableStateOf(false) }
    var supportTickets by remember { mutableStateOf(emptyList<NettioSupportTicket>()) }
    var supportLoading by remember { mutableStateOf(false) }
    var supportReloadKey by remember { mutableIntStateOf(0) }
    var supportBusy by remember { mutableStateOf(false) }
    var supportError by remember { mutableStateOf("") }
    var showPreferences by remember { mutableStateOf(false) }
    var notificationsEnabled by rememberSaveable { mutableStateOf(appPrefs.getBoolean("notifications_enabled", true)) }

    var mapReports by remember { mutableStateOf(emptyList<NettioEnvironmentReport>()) }
    var myMapReports by remember { mutableStateOf(emptyList<NettioEnvironmentReport>()) }
    var mapLoading by remember { mutableStateOf(false) }
    var mapError by remember { mutableStateOf("") }
    var mapReloadKey by remember { mutableIntStateOf(0) }
    var showReportDialog by remember { mutableStateOf(false) }
    var reportBusy by remember { mutableStateOf(false) }
    var reportError by remember { mutableStateOf("") }
    var reportAfterLogin by remember { mutableStateOf(false) }
    var showNotifications by remember { mutableStateOf(false) }

    var bookings by remember { mutableStateOf(emptyList<NettioBooking>()) }
    var bookingsLoading by remember { mutableStateOf(false) }
    var bookingsReloadKey by remember { mutableIntStateOf(0) }
    var bookingsError by remember { mutableStateOf("") }
    var notifications by remember { mutableStateOf(emptyList<NettioNotification>()) }
    var notificationsLoading by remember { mutableStateOf(false) }
    var notificationsError by remember { mutableStateOf("") }
    var notificationsReloadKey by remember { mutableIntStateOf(0) }

    LaunchedEffect(selectedTab, signedIn, bookingsReloadKey) {
        if (selectedTab == 2 && signedIn) {
            bookingsLoading = true
            bookingsError = ""
            try {
                bookings = NettioApi.bookings(context)
            } catch (error: Exception) {
                bookingsError = error.message ?: "Unable to load your bookings."
                if (bookingsError.contains("session", ignoreCase = true) ||
                    bookingsError.contains("sign in", ignoreCase = true)) {
                    signedIn = false
                }
            } finally {
                bookingsLoading = false
            }
        }
    }

    LaunchedEffect(showNotifications, signedIn, notificationsReloadKey) {
        if (showNotifications && signedIn) {
            notificationsLoading = true
            notificationsError = ""
            try {
                notifications = NettioApi.notifications(context)
            } catch (error: Exception) {
                notificationsError = error.message ?: "Unable to load your updates."
                if (notificationsError.contains("session", ignoreCase = true) ||
                    notificationsError.contains("sign in", ignoreCase = true)) signedIn = false
            } finally {
                notificationsLoading = false
            }
        }
    }

    LaunchedEffect(signedIn) {
        if (signedIn) {
            try {
                val profile = NettioApi.customerProfile(context)
                customerName = profile.fullName
                customerEmail = profile.email
                customerCity = profile.city
                customerPhone = profile.phone ?: ""
            } catch (_: Exception) {
                // Retain the last known identity while session recovery is attempted.
            }
        }
    }

    LaunchedEffect(selectedTab, mapReloadKey, signedIn) {
        if (selectedTab == 3) {
            mapLoading = true
            mapError = ""
            try {
                mapReports = NettioApi.communityMapReports(context)
                myMapReports = if (signedIn) {
                    try { NettioApi.myEnvironmentReports(context) } catch (_: Exception) { emptyList() }
                } else emptyList()
            } catch (error: Exception) {
                mapError = error.message ?: "The Green Map could not be loaded. Check your connection and retry."
            } finally {
                mapLoading = false
            }
        }
    }

    LaunchedEffect(showSupport, signedIn, supportReloadKey) {
        if (showSupport && signedIn) {
            supportLoading = true
            supportError = ""
            try {
                supportTickets = NettioApi.supportTickets(context)
            } catch (error: Exception) {
                supportError = error.message ?: "Your support history could not be loaded."
            } finally {
                supportLoading = false
            }
        }
    }

    LaunchedEffect(openRegistrationInitially) {
        if (openRegistrationInitially) onInitialRegistrationHandled()
    }

    Box(Modifier.fillMaxSize().background(Canvas).safeDrawingPadding()) {
        AnimatedContent(
            targetState = selectedTab,
            modifier = Modifier.fillMaxSize().padding(bottom = 82.dp),
            transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) },
            label = "main-tabs"
        ) { tab ->
            when (tab) {
                0 -> HomeScreen(
                    serviceArea = serviceArea,
                    preferredServices = preferredServices,
                    customerType = customerTypePreference,
                    serviceFrequency = serviceFrequencyPreference,
                    showUpdateButton = notificationsEnabled,
                    onChooseArea = { showAreaPicker = true },
                    onExplore = { selectedTab = 1 },
                    onOpenCategory = { selectedCategory = it },
                    onBookings = { selectedTab = 2 },
                    onGreenMap = { selectedTab = 3 },
                    onUpdates = { showNotifications = true },
                    onProfile = { selectedTab = 4 }
                )
                1 -> ExploreScreen(onOpenCategory = { selectedCategory = it })
                2 -> if (signedIn) {
                    BookingListScreen(
                        bookings = bookings,
                        loading = bookingsLoading,
                        error = bookingsError,
                        onRetry = { bookingsReloadKey++ },
                        onExplore = { selectedTab = 1 }
                    )
                } else {
                    EmptyStateScreen(
                        icon = R.drawable.ic_doc,
                        title = "Sign in to see your bookings",
                        message = "Your service requests and their payment and provider status will appear here.",
                        buttonText = "Sign in",
                        onAction = { showLogin = true },
                        accent = Color(0xFF4386CF),
                        soft = Color(0xFFE8F1FC)
                    )
                }
                3 -> GreenMapScreen(
                    reports = mapReports,
                    myReports = myMapReports,
                    loading = mapLoading,
                    error = mapError,
                    city = if (serviceArea != "Select your area") serviceArea.substringBefore(" - ").substringBefore(",").trim() else customerCity,
                    signedIn = signedIn,
                    onRefresh = { mapReloadKey++ },
                    onReport = { showReportDialog = true },
                    onSignIn = { reportAfterLogin = true; showLogin = true }
                )
                else -> if (signedIn && showPartnerWorkspace) {
                    NettioPartnerWorkspace(onBack = { showPartnerWorkspace = false })
                } else {
                    ProfileScreen(
                        signedIn = signedIn,
                        customerName = customerName,
                        customerEmail = customerEmail,
                        customerCity = customerCity,
                        customerPhone = customerPhone,
                        onSignIn = { showLogin = true },
                        onEditProfile = { if (signedIn) { showEditProfile = true; profileError = "" } else showLogin = true },
                        onChooseCity = { showAreaPicker = true },
                        onSupport = { if (signedIn) { showSupport = true; supportError = "" } else showLogin = true },
                        onPreferences = { showPreferences = true },
                        onOpenPartnerWorkspace = { showPartnerWorkspace = true },
                        onSignOut = {
                            scope.launch {
                                NettioApi.logout(context)
                                signedIn = false
                                showPartnerWorkspace = false
                                customerName = "Nettio customer"
                                customerEmail = ""
                                customerCity = ""
                                customerPhone = ""
                                bookings = emptyList()
                                selectedTab = 0
                            }
                        },
                        onExplore = { selectedTab = 1 }
                    )
                }
            }
        }

        FloatingNavigationBar(
            selectedTab = selectedTab,
            onSelect = { if (it == 2 && selectedTab == 2) bookingsReloadKey++ else selectedTab = it },
            modifier = Modifier.align(Alignment.BottomCenter).padding(horizontal = 16.dp, vertical = 10.dp)
        )
    }

    if (showLogin) {
        CustomerLoginDialog(
            identifier = loginIdentifier,
            password = loginPassword,
            busy = loginBusy,
            error = loginError,
            onIdentifierChange = { loginIdentifier = it; loginError = "" },
            onPasswordChange = { loginPassword = it; loginError = "" },
            onDismiss = {
                if (!loginBusy) {
                    showLogin = false
                    reportAfterLogin = false
                }
            },
            onRegister = {
                if (!loginBusy) {
                    showLogin = false
                    showRegister = true
                    loginError = ""
                }
            },
            onForgotPassword = {
                showLogin = false
                showPasswordReset = true
            },
            onSubmit = {
                if (loginBusy) return@CustomerLoginDialog
                loginBusy = true
                loginError = ""
                scope.launch {
                    try {
                        val customer = NettioApi.login(context, loginIdentifier, loginPassword)
                        customerName = customer.fullName
                        customerEmail = customer.email
                        customerCity = customer.city
                        customerPhone = customer.phone ?: ""
                        signedIn = true
                        showLogin = false
                        loginPassword = ""
                        if (reportAfterLogin) {
                            showReportDialog = true
                            reportAfterLogin = false
                        }
                    } catch (error: Exception) {
                        loginError = error.message ?: "Sign-in failed. Check your details and try again."
                    } finally {
                        loginBusy = false
                    }
                }
            }
        )
    }

    if (showPasswordReset) {
        PasswordResetDialog(
            onDismiss = { showPasswordReset = false },
            onResetComplete = {
                showPasswordReset = false
                loginIdentifier = loginIdentifier.trim()
                loginPassword = ""
                showLogin = true
                loginError = "Your password has been reset. Sign in with your new password."
            }
        )
    }

    if (showRegister) {
        NettioCustomerRegisterDialog(
            onDismiss = { showRegister = false },
            onRegistered = { customer ->
                customerName = customer.fullName
                customerEmail = customer.email
                customerCity = customer.city
                customerPhone = customer.phone ?: ""
                signedIn = true
                showRegister = false
                loginPassword = ""
                if (reportAfterLogin) {
                    showReportDialog = true
                    reportAfterLogin = false
                }
            }
        )
    }

    selectedCategory?.let { category ->
        ServiceDetailsSheet(
            category = category,
            onDismiss = { selectedCategory = null },
            onBook = {
                selectedCategory = null
                bookingCategory = it
                if (!signedIn) showLogin = true
            }
        )
    }
    bookingCategory?.takeIf { signedIn }?.let { category ->
        NettioBookServiceDialog(
            categoryName = category.name,
            onDismiss = { bookingCategory = null },
            onBookingCreated = {
                bookingCategory = null
                bookingsReloadKey++
                selectedTab = 2
            }
        )
    }
    if (showAreaPicker) {
        AreaPickerDialog(
            currentArea = serviceArea,
            onChoose = {
                serviceArea = it
                appPrefs.edit().putString("preferred_city", it).apply()
                if (customerCity.isBlank()) customerCity = it.substringBefore(" - ").substringBefore(",")
                showAreaPicker = false
            },
            onDismiss = { showAreaPicker = false }
        )
    }

    if (showReportDialog) {
        EnvironmentReportDialog(
            city = if (customerCity.isNotBlank()) customerCity else serviceArea,
            busy = reportBusy,
            error = reportError,
            onDismiss = { if (!reportBusy) showReportDialog = false },
            onSubmit = { type, title, description, address, latitude, longitude ->
                reportBusy = true
                reportError = ""
                scope.launch {
                    try {
                        NettioApi.submitEnvironmentReport(context, type, title, description, address, latitude, longitude)
                        showReportDialog = false
                        mapReloadKey++
                    } catch (error: Exception) {
                        reportError = error.message ?: "Your report could not be submitted."
                    } finally {
                        reportBusy = false
                    }
                }
            }
        )
    }

    if (showEditProfile) {
        CustomerProfileDialog(
            email = customerEmail,
            initialName = customerName,
            initialCity = customerCity,
            initialPhone = customerPhone,
            busy = profileBusy,
            error = profileError,
            onDismiss = { if (!profileBusy) showEditProfile = false },
            onSave = { name, city, phone ->
                profileBusy = true
                profileError = ""
                scope.launch {
                    try {
                        val updated = NettioApi.updateCustomerProfile(context, name, city, phone)
                        customerName = updated.fullName
                        customerCity = updated.city
                        customerPhone = updated.phone ?: ""
                        showEditProfile = false
                    } catch (error: Exception) {
                        profileError = error.message ?: "Your profile could not be saved."
                    } finally {
                        profileBusy = false
                    }
                }
            }
        )
    }

    if (showSupport) {
        SupportTicketDialog(
            tickets = supportTickets,
            loading = supportLoading,
            busy = supportBusy,
            error = supportError,
            onDismiss = { if (!supportBusy) showSupport = false },
            onSubmit = { category, subject, message ->
                if (!signedIn) {
                    showSupport = false
                    showLogin = true
                } else {
                    supportBusy = true
                    supportError = ""
                    scope.launch {
                        try {
                            NettioApi.createSupportTicket(context, category, subject, message)
                            supportReloadKey++
                            showSupport = false
                        } catch (error: Exception) {
                            supportError = error.message ?: "Your support request could not be sent."
                        } finally {
                            supportBusy = false
                        }
                    }
                }
            }
        )
    }

    if (showPreferences) {
        AppPreferencesDialog(
            notificationsEnabled = notificationsEnabled,
            onDismiss = { showPreferences = false },
            onSave = { enabled ->
                notificationsEnabled = enabled
                appPrefs.edit().putBoolean("notifications_enabled", enabled).apply()
                showPreferences = false
            }
        )
    }

    if (showNotifications) {
        AlertDialog(
            onDismissRequest = { showNotifications = false },
            title = { Text("Your updates", fontWeight = FontWeight.Bold) },
            text = {
                Column(
                    Modifier.fillMaxWidth().heightIn(max = 360.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (!signedIn) {
                        Text("Sign in to see booking, payment and provider updates.", color = Muted, fontSize = 12.sp)
                    } else if (notificationsLoading) {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                    } else if (notifications.isEmpty()) {
                        Text(notificationsError.ifBlank { "You're all caught up. Updates will appear here when something changes." }, color = Muted, fontSize = 12.sp)
                    } else {
                        notifications.forEach { item ->
                            Column(Modifier.fillMaxWidth().background(if (item.isRead) Color(0xFFF6F8F6) else Color(0xFFEAF3EF), RoundedCornerShape(12.dp)).padding(12.dp)) {
                                Text(item.title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                Text(item.body, color = Muted, fontSize = 11.sp, lineHeight = 15.sp)
                                if (!item.isRead) TextButton(onClick = {
                                    scope.launch {
                                        try { NettioApi.markNotificationRead(context, item.id); notificationsReloadKey++ }
                                        catch (error: Exception) { notificationsError = error.message ?: "Unable to update this notification." }
                                    }
                                }) { Text("Mark as read") }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Row {
                    if (signedIn && notifications.any { !it.isRead }) {
                        TextButton(onClick = {
                            scope.launch {
                                try { NettioApi.markAllNotificationsRead(context); notificationsReloadKey++ }
                                catch (error: Exception) { notificationsError = error.message ?: "Unable to update notifications." }
                            }
                        }) { Text("Mark all read") }
                    }
                    TextButton(onClick = {
                        if (!signedIn) showLogin = true
                        showNotifications = false
                    }) { Text(if (signedIn) "Close" else "Sign in") }
                }
            },
            shape = RoundedCornerShape(22.dp)
        )
    }
}

@Composable
private fun NotificationListScreen(
    notifications: List<NettioNotification>,
    loading: Boolean,
    error: String,
    onRetry: () -> Unit,
    onRead: (String) -> Unit,
    onReadAll: () -> Unit,
    onExplore: () -> Unit
) {
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 22.dp, bottom = 30.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Updates", color = Ink, fontSize = 27.sp, fontWeight = FontWeight.Bold)
                    Text("Booking and service updates from Nettio.", color = Muted, fontSize = 12.sp)
                }
                if (notifications.any { !it.isRead }) {
                    TextButton(onClick = onReadAll) { Text("Mark all read") }
                }
            }
        }
        if (loading) item {
            Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Emerald)
            }
        }
        if (error.isNotBlank()) item {
            Surface(color = Color(0xFFFFF1E9), shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(error, color = Ink, fontSize = 12.sp)
                    TextButton(onClick = onRetry) { Text("Try again") }
                }
            }
        }
        if (!loading && notifications.isEmpty() && error.isBlank()) item {
            EmptyInline("No updates yet", "When a payment or provider changes a booking status, the update will appear here.")
            OutlinedButton(onClick = onExplore, modifier = Modifier.fillMaxWidth()) { Text("Explore services") }
        }
        items(notifications) { notification ->
            Surface(
                color = if (notification.isRead) White else Color(0xFFF0F7F1),
                shape = RoundedCornerShape(16.dp),
                shadowElevation = 1.dp
            ) {
                Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(notification.title, Modifier.weight(1f), color = Ink, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        if (!notification.isRead) {
                            Surface(color = Emerald, shape = RoundedCornerShape(30.dp)) {
                                Text("NEW", Modifier.padding(horizontal = 8.dp, vertical = 4.dp), color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Text(notification.body, color = Muted, fontSize = 12.sp, lineHeight = 17.sp)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(notification.createdAt.replace('T', ' ').take(16), color = Muted, fontSize = 10.sp)
                        Spacer(Modifier.weight(1f))
                        if (!notification.isRead) TextButton(onClick = { onRead(notification.id) }) { Text("Mark read") }
                    }
                }
            }
        }
    }
}

@Composable
private fun CustomerLoginDialog(
    identifier: String,
    password: String,
    busy: Boolean,
    error: String,
    onIdentifierChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onDismiss: () -> Unit,
    onRegister: () -> Unit,
    onForgotPassword: () -> Unit,
    onSubmit: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Sign in to Nettio", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Sign in with your email address and password.", color = Muted, fontSize = 12.sp)
                OutlinedTextField(
                    value = identifier,
                    onValueChange = onIdentifierChange,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    label = { Text("Email address or phone number") },
                    placeholder = { Text("you@example.com") }
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = onPasswordChange,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    label = { Text("Password") },
                    visualTransformation = PasswordVisualTransformation()
                )
                TextButton(onClick = onForgotPassword, contentPadding = PaddingValues(0.dp)) {
                    Text("Forgot password?", color = Color(0xFF477FC2), fontSize = 11.sp)
                }
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                Text("Phone-based accounts can still sign in with the phone number they registered.", color = Muted, fontSize = 10.sp)
            }
        },
        confirmButton = {
            Button(onClick = onSubmit, enabled = !busy && identifier.isNotBlank() && password.isNotBlank()) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                else Text("Sign in")
            }
        },
        dismissButton = {
            Row {
                TextButton(onClick = onRegister, enabled = !busy) { Text("Create account") }
                TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") }
            }
        },
        shape = RoundedCornerShape(22.dp),
        containerColor = White
    )
}

@Composable
private fun BookingListScreen(
    bookings: List<NettioBooking>,
    loading: Boolean,
    error: String,
    onRetry: () -> Unit,
    onExplore: () -> Unit
) {
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 22.dp, bottom = 30.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("My bookings", color = Ink, fontSize = 27.sp, fontWeight = FontWeight.Bold)
            Text("Follow payment and service progress from one place.", color = Muted, fontSize = 12.sp)
        }
        if (loading) item {
            Box(Modifier.fillMaxWidth().padding(30.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Emerald)
            }
        }
        if (error.isNotBlank()) item {
            Surface(color = Color(0xFFFFF1E9), shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(error, color = Ink, fontSize = 12.sp)
                    TextButton(onClick = onRetry) { Text("Try again") }
                }
            }
        }
        if (!loading && bookings.isEmpty() && error.isBlank()) item {
            EmptyInline("No bookings yet", "When you place a service request, its status and payment details will appear here.")
            OutlinedButton(onClick = onExplore, modifier = Modifier.fillMaxWidth()) { Text("Explore services") }
        }
        items(bookings) { booking ->
            Surface(color = White, shape = RoundedCornerShape(17.dp), shadowElevation = 1.dp) {
                Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(booking.serviceName, Modifier.weight(1f), color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Surface(color = Mint, shape = RoundedCornerShape(20.dp)) {
                            Text(
                                booking.status.replace('_', ' '),
                                Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                                color = Forest, fontSize = 10.sp, fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                    Text(booking.reference, color = Muted, fontSize = 10.sp)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Payment", color = Muted, fontSize = 10.sp)
                        Spacer(Modifier.width(6.dp))
                        Surface(
                            color = if (booking.paymentStatus == "successful") Mint else Color(0xFFFFF3E6),
                            shape = RoundedCornerShape(20.dp)
                        ) {
                            Text(
                                booking.paymentStatus.replace('_', ' '),
                                Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                color = Ink, fontSize = 10.sp, fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                    if (booking.city.isNotBlank() || booking.neighborhood.isNotBlank()) {
                        Text(listOf(booking.neighborhood, booking.city).filter { it.isNotBlank() }.joinToString(", "), color = Muted, fontSize = 11.sp)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(String.format("%,d FCFA", booking.totalXaf), color = Ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Spacer(Modifier.weight(1f))
                        Text(booking.scheduledFor?.replace('T', ' ')?.take(16) ?: "Schedule pending", color = Muted, fontSize = 10.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun HomeScreen(
    serviceArea: String,
    preferredServices: List<String>,
    customerType: String,
    serviceFrequency: String,
    showUpdateButton: Boolean,
    onChooseArea: () -> Unit,
    onExplore: () -> Unit,
    onOpenCategory: (ServiceCategory) -> Unit,
    onBookings: () -> Unit,
    onGreenMap: () -> Unit,
    onUpdates: () -> Unit,
    onProfile: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 18.dp, bottom = 30.dp),
        verticalArrangement = Arrangement.spacedBy(22.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("NETTIO", color = Forest, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 2.sp)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        if (customerType == "Business") "Welcome to Nettio 👋" else "Hello there 👋",
                        color = Ink, fontSize = 25.sp, fontWeight = FontWeight.Bold
                    )
                    Text(
                        if (customerType == "Business") "Find services for your workplace."
                        else if (serviceFrequency == "Regularly") "Your everyday services, made easier."
                        else "What can we help you with today?",
                        color = Muted, fontSize = 13.sp
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (showUpdateButton) RoundIconButton(icon = Icons.Default.Notifications, description = "Updates", onClick = onUpdates)
                    RoundIconButton(icon = Icons.Default.Person, description = "Profile", onClick = onProfile)
                }
            }
        }
        item {
            Surface(
                onClick = onChooseArea,
                modifier = Modifier.fillMaxWidth(),
                color = White,
                shape = RoundedCornerShape(14.dp),
                shadowElevation = 1.dp
            ) {
                Row(Modifier.padding(horizontal = 13.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.LocationOn, null, tint = Emerald, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Service area", color = Muted, fontSize = 10.sp)
                        Text(serviceArea, color = Ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Text(if (serviceArea == "Select your area") "Choose" else "Change", color = Emerald, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        item { HeroBanner(onExplore) }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                QuickActionCard(
                    modifier = Modifier.weight(1f),
                    title = "My bookings",
                    subtitle = "View activity",
                    icon = Icons.Default.DateRange,
                    tint = Color(0xFF4386CF),
                    soft = Color(0xFFE8F1FC),
                    onClick = onBookings
                )
                QuickActionCard(
                    modifier = Modifier.weight(1f),
                    title = "Explore",
                    subtitle = "Find a service",
                    icon = Icons.Default.Search,
                    tint = Color(0xFF9A73D2),
                    soft = Color(0xFFF1EAFB),
                    onClick = onExplore
                )
            }
        }
        item {
            Surface(
                onClick = onGreenMap,
                modifier = Modifier.fillMaxWidth(),
                color = Color(0xFFE8F0FA),
                shape = RoundedCornerShape(20.dp)
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(Color(0xFFD6E4F5)), contentAlignment = Alignment.Center) {
                        Text("🌱", fontSize = 23.sp)
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Green Map & community reports", color = Color(0xFF294D6B), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        Text("See local issues. Share what needs attention.", color = Color(0xFF607B92), fontSize = 10.sp)
                    }
                    Icon(Icons.Default.ArrowForward, null, tint = Color(0xFF477FC2))
                }
            }
        }
        item {
            SectionHeading(
                if (preferredServices.isNotEmpty()) "Picked for your needs" else "Popular services",
                "See all",
                onExplore
            )
        }
        val orderedCategories = categories.sortedBy { category ->
            val preferenceName = when (category.name) {
                "Products & supplies" -> "Cleaning supplies"
                "Business contracts" -> "Business services"
                else -> category.name
            }
            val index = preferredServices.indexOf(preferenceName)
            if (index < 0) Int.MAX_VALUE else index
        }
        items((orderedCategories.size + 1) / 2) { rowIndex ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val first = orderedCategories[rowIndex * 2]
                ServiceCard(first, Modifier.weight(1f)) { onOpenCategory(first) }
                if (rowIndex * 2 + 1 < orderedCategories.size) {
                    val second = orderedCategories[rowIndex * 2 + 1]
                    ServiceCard(second, Modifier.weight(1f)) { onOpenCategory(second) }
                } else {
                    Spacer(Modifier.weight(1f))
                }
            }
        }
        item {
            HowItWorksCard()
        }
    }
}

@Composable
private fun HeroBanner(onExplore: () -> Unit) {
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp))
            .background(Brush.linearGradient(listOf(Color(0xFF244E70), Color(0xFF357D88), Color(0xFF668C79))))
    ) {
        Column(Modifier.padding(22.dp)) {
            Surface(color = White.copy(alpha = 0.16f), shape = RoundedCornerShape(30.dp)) {
                Text("ONE PLACE. MORE CONVENIENCE.", Modifier.padding(horizontal = 11.dp, vertical = 7.dp), color = White, fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            }
            Spacer(Modifier.height(17.dp))
            Text("Make space for what matters.", color = White, fontSize = 25.sp, fontWeight = FontWeight.Bold, lineHeight = 30.sp)
            Spacer(Modifier.height(7.dp))
            Text("Find cleaning, laundry, waste collection and rental services with Nettio.", color = White.copy(alpha = 0.88f), fontSize = 13.sp, lineHeight = 19.sp)
            Spacer(Modifier.height(18.dp))
            Surface(onClick = onExplore, color = White, shape = RoundedCornerShape(14.dp)) {
                Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Explore services", color = Color(0xFF244E70), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Spacer(Modifier.width(10.dp))
                    Icon(Icons.Default.ArrowForward, null, tint = Color(0xFF244E70), modifier = Modifier.size(16.dp))
                }
            }
        }
    }
}

@Composable
private fun QuickActionCard(
    modifier: Modifier,
    title: String,
    subtitle: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    tint: Color,
    soft: Color,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier,
        onClick = onClick,
        color = White,
        shape = RoundedCornerShape(20.dp),
        shadowElevation = 1.dp
    ) {
        Row(Modifier.padding(13.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(RoundedCornerShape(13.dp)).background(soft), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = tint, modifier = Modifier.size(21.dp))
            }
            Spacer(Modifier.width(9.dp))
            Column(Modifier.weight(1f)) {
                Text(title, color = Ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(subtitle, color = Muted, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun SectionHeading(title: String, action: String, onAction: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f), color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
        TextButton(onClick = onAction, contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)) {
            Text(action, color = Emerald, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.width(3.dp))
            Icon(Icons.Default.ArrowForward, null, tint = Emerald, modifier = Modifier.size(14.dp))
        }
    }
}

@Composable
private fun ServiceCard(category: ServiceCategory, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Surface(
        modifier = modifier,
        onClick = onClick,
        color = White,
        shape = RoundedCornerShape(20.dp),
        shadowElevation = 1.dp
    ) {
        Column(Modifier.padding(13.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(43.dp).clip(RoundedCornerShape(14.dp)).background(category.soft),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(painterResource(category.icon), null, tint = category.tint, modifier = Modifier.size(27.dp))
                }
                Spacer(Modifier.weight(1f))
                Icon(Icons.Default.ArrowForward, null, tint = Muted.copy(alpha = 0.7f), modifier = Modifier.size(16.dp))
            }
            Spacer(Modifier.height(13.dp))
            Text(category.name, color = Ink, fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(4.dp))
            Text(category.subtitle, color = Muted, fontSize = 10.sp, lineHeight = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun HowItWorksCard() {
    Surface(color = Color(0xFFEFF4F0), shape = RoundedCornerShape(22.dp)) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("A better way to get things done", color = Ink, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            StepRow("01", "Choose a service", "Tell us what your space needs.")
            StepRow("02", "Find a service partner", "Discover the right type of help.")
            StepRow("03", "Stay up to date", "Keep service information together.")
        }
    }
}

@Composable
private fun StepRow(number: String, title: String, body: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(34.dp).clip(CircleShape).background(White), contentAlignment = Alignment.Center) {
            Text(number, color = Emerald, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.width(11.dp))
        Column {
            Text(title, color = Ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Text(body, color = Muted, fontSize = 11.sp)
        }
    }
}

@Composable
private fun ExploreScreen(onOpenCategory: (ServiceCategory) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    val filtered = categories.filter {
        it.name.contains(query, ignoreCase = true) ||
            it.subtitle.contains(query, ignoreCase = true) ||
            it.options.any { option -> option.contains(query, ignoreCase = true) }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 22.dp, bottom = 30.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Text("Explore", color = Ink, fontSize = 28.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(5.dp))
            Text("Find the right service for your home or business.", color = Muted, fontSize = 13.sp)
        }
        item {
            Surface(color = White, shape = RoundedCornerShape(16.dp), shadowElevation = 1.dp) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Search, null, tint = Muted)
                    Spacer(Modifier.width(10.dp))
                    BasicTextField(
                        value = query,
                        onValueChange = { query = it },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        textStyle = LocalTextStyle.current.copy(color = Ink, fontSize = 14.sp),
                        decorationBox = { inner ->
                            Box {
                                if (query.isEmpty()) Text("Search services or options", color = Muted, fontSize = 13.sp)
                                inner()
                            }
                        }
                    )
                }
            }
        }
        item { Text(if (query.isBlank()) "All services" else "Search results", color = Ink, fontSize = 17.sp, fontWeight = FontWeight.Bold) }
        if (filtered.isEmpty()) {
            item {
                EmptyInline("No matching service", "Try another word, such as laundry, carpet or pickup.")
            }
        } else {
            items((filtered.size + 1) / 2) { rowIndex ->
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    val first = filtered[rowIndex * 2]
                    ServiceCard(first, Modifier.weight(1f)) { onOpenCategory(first) }
                    if (rowIndex * 2 + 1 < filtered.size) {
                        val second = filtered[rowIndex * 2 + 1]
                        ServiceCard(second, Modifier.weight(1f)) { onOpenCategory(second) }
                    } else Spacer(Modifier.weight(1f))
                }
            }
        }
        item {
            Text("Nettio connects you with independent local service partners. Select a service to review its scope, local availability and booking options.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp)
        }
    }
}

@Composable
private fun EmptyInline(title: String, message: String) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(White).padding(22.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(title, color = Ink, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        Text(message, color = Muted, textAlign = TextAlign.Center, fontSize = 12.sp)
    }
}

@Composable
private fun EmptyStateScreen(
    icon: Int,
    title: String,
    message: String,
    buttonText: String,
    onAction: () -> Unit,
    accent: Color,
    soft: Color
) {
    Column(
        Modifier.fillMaxSize().padding(horizontal = 28.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(Modifier.size(150.dp).clip(RoundedCornerShape(42.dp)).background(soft), contentAlignment = Alignment.Center) {
            Icon(painterResource(icon), null, tint = accent, modifier = Modifier.size(88.dp))
        }
        Spacer(Modifier.height(28.dp))
        Text(title, color = Ink, fontSize = 23.sp, lineHeight = 29.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        Spacer(Modifier.height(10.dp))
        Text(message, color = Muted, fontSize = 13.sp, lineHeight = 20.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(24.dp))
        Button(onClick = onAction, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth().height(52.dp)) {
            Text(buttonText, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.width(8.dp))
            Icon(Icons.Default.ArrowForward, null)
        }
    }
}

@Composable
private fun ProfileScreen(
    signedIn: Boolean,
    customerName: String,
    customerEmail: String,
    customerCity: String,
    customerPhone: String,
    onSignIn: () -> Unit,
    onEditProfile: () -> Unit,
    onChooseCity: () -> Unit,
    onSupport: () -> Unit,
    onPreferences: () -> Unit,
    onOpenPartnerWorkspace: () -> Unit,
    onSignOut: () -> Unit,
    onExplore: () -> Unit
) {
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(20.dp, 22.dp, 20.dp, 30.dp),
        verticalArrangement = Arrangement.spacedBy(13.dp)
    ) {
        item {
            Text("Your profile", color = Ink, fontSize = 28.sp, fontWeight = FontWeight.ExtraBold)
            Text("Your Nettio identity, preferences and support.", color = Muted, fontSize = 13.sp)
        }
        item {
            Surface(color = White, shape = RoundedCornerShape(22.dp), shadowElevation = 1.dp) {
                Row(Modifier.fillMaxWidth().padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(56.dp).clip(CircleShape).background(Color(0xFFE7F0FA)), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.Person, null, tint = Color(0xFF477FC2), modifier = Modifier.size(30.dp))
                    }
                    Spacer(Modifier.width(13.dp))
                    Column(Modifier.weight(1f)) {
                        Text(if (signedIn) customerName else "Welcome to Nettio", color = Ink, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        Text(if (signedIn) customerEmail.ifBlank { "Email not available" } else "Create an account to manage your services.", color = Muted, fontSize = 11.sp)
                        if (signedIn) Text(
                            listOf(customerCity, customerPhone).filter { it.isNotBlank() }.joinToString(" · ").ifBlank { "Add your city and phone (optional)" },
                            color = Muted, fontSize = 10.sp
                        )
                    }
                }
            }
        }
        item { ProfileOption("Personal details", "Name, email, city and optional phone", onEditProfile, Color(0xFFE9F0FA), Color(0xFF477FC2), "👤") }
        item { ProfileOption("Service area", "Choose where you need services", onChooseCity, Color(0xFFFAF0E2), Color(0xFFBE843C), "📍") }
        item { ProfileOption("Help & support", "Send a message to the Nettio support team", onSupport, Color(0xFFF1EBF8), Color(0xFF8C6AB9), "💬") }
        item { ProfileOption("App preferences", "Language and service notifications", onPreferences, Color(0xFFE6F3EE), Color(0xFF25856B), "⚙️") }
        item {
            OutlinedButton(
                onClick = if (signedIn) onOpenPartnerWorkspace else onSignIn,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(15.dp)
            ) { Text(if (signedIn) "Open partner workspace" else "Sign in to your account") }
        }
        item {
            Button(
                onClick = if (signedIn) onSignOut else onSignIn,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(15.dp),
                colors = if (signedIn) ButtonDefaults.buttonColors(containerColor = Color(0xFF8A3D3D)) else ButtonDefaults.buttonColors()
            ) { Text(if (signedIn) "Sign out" else "Sign in") }
        }
        item {
            OutlinedButton(onClick = onExplore, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(15.dp)) {
                Text("Explore services")
            }
        }
        item { Text("Nettio • Your space, made easier.", color = Muted, fontSize = 11.sp, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center) }
    }
}

@Composable
private fun ProfileOption(
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    soft: Color,
    tint: Color,
    emoji: String
) {
    Surface(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        color = White,
        shape = RoundedCornerShape(17.dp),
        shadowElevation = 1.dp
    ) {
        Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(41.dp).clip(RoundedCornerShape(13.dp)).background(soft), contentAlignment = Alignment.Center) {
                Text(emoji, fontSize = 18.sp)
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(title, color = Ink, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                Text(subtitle, color = Muted, fontSize = 10.sp, lineHeight = 14.sp)
            }
            Text("›", color = tint, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        }
    }
}


@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ServiceDetailsSheet(category: ServiceCategory, onDismiss: () -> Unit, onBook: (ServiceCategory) -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = White,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp).padding(bottom = 24.dp)) {
            Box(Modifier.size(60.dp).clip(RoundedCornerShape(18.dp)).background(category.soft), contentAlignment = Alignment.Center) {
                Icon(painterResource(category.icon), null, tint = category.tint, modifier = Modifier.size(36.dp))
            }
            Spacer(Modifier.height(15.dp))
            Text(category.name, color = Ink, fontSize = 23.sp, fontWeight = FontWeight.Bold)
            Text(category.subtitle, color = Muted, fontSize = 13.sp)
            Spacer(Modifier.height(20.dp))
            Text("What you can request", color = Ink, fontSize = 14.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(10.dp))
            category.options.forEach { option ->
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(Modifier.size(28.dp).clip(CircleShape).background(category.soft), contentAlignment = Alignment.Center) {
                        Text("✓", color = category.tint, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(11.dp))
                    Text(option, color = Ink, fontSize = 13.sp)
                }
            }
            Spacer(Modifier.height(12.dp))
            Surface(color = Canvas, shape = RoundedCornerShape(14.dp)) {
                Text(
                    "Availability and prices are checked live. Booking is available only where Nettio has published an active price.",
                    Modifier.fillMaxWidth().padding(13.dp),
                    color = Muted,
                    fontSize = 11.sp,
                    lineHeight = 16.sp
                )
            }
            Spacer(Modifier.height(16.dp))
            Button(onClick = { onBook(category) }, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(16.dp)) {
                Text("Check availability & book")
            }
            TextButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) { Text("Close") }
        }
    }
}


@Composable
private fun AreaPickerDialog(
    currentArea: String,
    onChoose: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val areas = listOf("Douala", "Yaoundé", "Bafoussam", "Bamenda", "Other")
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.LocationOn, null, tint = Emerald) },
        title = { Text("Choose your service area", color = Ink, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Select the city where you need services.", color = Muted, fontSize = 12.sp)
                areas.forEach { area ->
                    Surface(
                        onClick = { onChoose(area) },
                        color = if (currentArea == area) Mint else Canvas,
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = 13.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(area, Modifier.weight(1f), color = Ink, fontWeight = FontWeight.Medium, fontSize = 13.sp)
                            if (currentArea == area) Text("Selected", color = Emerald, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        },
        shape = RoundedCornerShape(24.dp),
        containerColor = White
    )
}

@Composable
private fun FloatingNavigationBar(
    selectedTab: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.fillMaxWidth().shadow(16.dp, RoundedCornerShape(28.dp)),
        color = White,
        shape = RoundedCornerShape(28.dp),
        tonalElevation = 3.dp
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 5.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceEvenly
        ) {
            val icons = listOf(
                Icons.Default.Home,
                Icons.Default.Menu,
                Icons.Default.DateRange,
                Icons.Default.Notifications,
                Icons.Default.Person
            )
            tabNames.forEachIndexed { index, label ->
                val selected = selectedTab == index
                Column(
                    modifier = Modifier.weight(1f).clip(RoundedCornerShape(20.dp))
                        .clickable { onSelect(index) }.padding(vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Box(
                        Modifier.height(31.dp).width(if (selected) 54.dp else 44.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(if (selected) Mint else Color.Transparent),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            icons[index],
                            contentDescription = label,
                            tint = if (selected) Forest else Muted,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Spacer(Modifier.height(3.dp))
                    Text(
                        label,
                        color = if (selected) Forest else Muted,
                        fontSize = 9.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
private fun RoundIconButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    description: String,
    onClick: () -> Unit
) {
    Surface(
        onClick = onClick,
        color = White,
        shape = CircleShape,
        shadowElevation = 1.dp,
        modifier = Modifier.size(43.dp)
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = description, tint = Ink, modifier = Modifier.size(20.dp))
        }
    }
}
