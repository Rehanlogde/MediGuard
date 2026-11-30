import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'core/models.dart';
import 'core/providers.dart';
import 'features/account/account_screens.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/session.dart';
import 'features/doctor/doctor_screens.dart';
import 'features/patient/patient_screens.dart';
import 'features/prescriptions/prescription_screen.dart';
import 'features/reminders/reminders.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  AppClock.initialize();
  final gateway = LocalReminderGateway();
  String? initializationError;
  try {
    await gateway.initialize();
  } catch (_) {
    initializationError =
        'Notification setup failed. Reminders may be unavailable; try again after restarting the app.';
  }
  runApp(
    ProviderScope(
      overrides: [gatewayProvider.overrideWithValue(gateway)],
      child: MediGuardApp(initializationError: initializationError),
    ),
  );
}

class MediGuardApp extends ConsumerStatefulWidget {
  final String? initializationError;
  const MediGuardApp({super.key, this.initializationError});
  @override
  ConsumerState<MediGuardApp> createState() => _MediGuardAppState();
}

class _MediGuardAppState extends ConsumerState<MediGuardApp>
    with WidgetsBindingObserver {
  late final GoRouter router;
  late final SessionController session;
  String? pendingRoute;
  final messenger = GlobalKey<ScaffoldMessengerState>();
  bool syncing = false;
  String? lastUser;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    session = ref.read(sessionProvider);
    final gateway = ref.read(gatewayProvider);
    pendingRoute = gateway.launchRoute;
    router = GoRouter(
      initialLocation: '/loading',
      refreshListenable: session,
      redirect: (_, state) =>
          roleRedirect(session.user, session.restoring, state.uri.path),
      routes: [
        GoRoute(
          path: '/loading',
          builder: (_, _) =>
              const Scaffold(body: Center(child: CircularProgressIndicator())),
        ),
        GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
        ShellRoute(
          builder: (context, state, child) => AppShell(
            key: ValueKey(session.user?.id),
            path: state.uri.path,
            child: child,
          ),
          routes: [
            GoRoute(
              path: '/patient/treatments',
              builder: (_, _) => const TreatmentsScreen(),
            ),
            GoRoute(
              path: '/patient/today',
              builder: (_, _) => const DosesScreen(),
            ),
            GoRoute(
              path: '/patient/history',
              builder: (_, _) => const DosesScreen(history: true),
            ),
            GoRoute(
              path: '/patient/profile',
              builder: (_, _) => const ProfileScreen(),
            ),
            GoRoute(
              path: '/doctor/queue',
              builder: (_, _) => const QueueScreen(),
            ),
            GoRoute(
              path: '/doctor/patients',
              builder: (_, _) => const PatientsScreen(),
            ),
            GoRoute(
              path: '/doctor/patients/:id',
              builder: (_, state) =>
                  TreatmentsScreen(patientId: state.pathParameters['id']),
            ),
            GoRoute(
              path: '/doctor/follow-ups',
              builder: (_, _) => const FollowUpsScreen(),
            ),
            GoRoute(
              path: '/doctor/profile',
              builder: (_, _) => const ProfileScreen(),
            ),
            GoRoute(
              path: '/doctor/statistics',
              builder: (_, _) => const StatisticsScreen(),
            ),
            GoRoute(
              path: '/doctor/prescribe',
              builder: (_, state) => PrescriptionScreen(
                appointment: state.extra is Appointment
                    ? state.extra as Appointment
                    : null,
              ),
            ),
            GoRoute(
              path: '/notifications',
              builder: (_, _) => const NotificationsScreen(),
            ),
          ],
        ),
      ],
    );
    gateway.onTap = (path) {
      if (session.user == null || session.restoring) {
        pendingRoute = path;
      } else {
        router.go(path);
      }
    };
    session.addListener(sessionChanged);
    Future.microtask(session.restore);
    if (widget.initializationError != null) {
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => messenger.currentState?.showSnackBar(
          SnackBar(content: Text(widget.initializationError!)),
        ),
      );
    }
  }

  void sessionChanged() {
    final id = session.user?.id;
    if (id == null) {
      lastUser = null;
      return;
    }
    if (id != lastUser) {
      lastUser = id;
      unawaited(synchronize());
      if (pendingRoute != null) {
        final route = pendingRoute!;
        pendingRoute = null;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) router.go(route);
        });
      }
    }
  }

  Future<void> synchronize() async {
    final user = session.user;
    if (user == null || user.isDoctor || syncing) return;
    syncing = true;
    try {
      final repo = ref.read(repositoryProvider);
      final prescriptions = await repo.prescriptions();
      final doses = await repo.doses();
      await ref.read(reminderProvider).reconcile(user.id, prescriptions, doses);
    } catch (e) {
      if (mounted && session.user?.id == user.id) {
        messenger.currentState?.showSnackBar(
          SnackBar(content: Text('Reminder sync incomplete. $e')),
        );
      }
    } finally {
      syncing = false;
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) unawaited(synchronize());
  }

  @override
  void dispose() {
    session.removeListener(sessionChanged);
    router.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'MediGuard',
    debugShowCheckedModeBanner: false,
    routerConfig: router,
    scaffoldMessengerKey: messenger,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xff12613f),
        primary: const Color(0xff12613f),
        surface: Colors.white,
      ),
      scaffoldBackgroundColor: const Color(0xfff4f8f5),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0.5,
        shadowColor: const Color(0x1812613f),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0xfff7faf8),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(48, 50),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(minimumSize: const Size(48, 48)),
      ),
      navigationBarTheme: const NavigationBarThemeData(
        backgroundColor: Colors.white,
        indicatorColor: Color(0xffdcefe3),
      ),
    ),
  );
}

class AppShell extends ConsumerWidget {
  final String path;
  final Widget child;
  const AppShell({super.key, required this.path, required this.child});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(sessionProvider).user;
    if (user == null) return const SizedBox.shrink();
    final doctor = user.isDoctor;
    final routes = doctor
        ? ['queue', 'patients', 'follow-ups', 'profile']
        : ['treatments', 'today', 'history', 'profile'];
    final labels = doctor
        ? ['Queue', 'Patients', 'Follow-ups', 'Profile']
        : ['Treatments', 'Today', 'History', 'Profile'];
    final icons = doctor
        ? [
            Icons.format_list_numbered,
            Icons.people_outline,
            Icons.event_available_outlined,
            Icons.person_outline,
          ]
        : [
            Icons.medication_outlined,
            Icons.today_outlined,
            Icons.history,
            Icons.person_outline,
          ];
    final prefix = doctor ? '/doctor/' : '/patient/';
    final index = routes.indexWhere((r) => path == '$prefix$r');
    return Scaffold(
      appBar: AppBar(
        leading: GoRouter.of(context).canPop()
            ? IconButton(
                tooltip: 'Back',
                icon: const Icon(Icons.arrow_back),
                onPressed: () => context.pop(),
              )
            : const Icon(Icons.health_and_safety_outlined),
        title: const Text(
          'MediGuard',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
        actions: [
          if (doctor)
            IconButton(
              tooltip: 'Statistics',
              onPressed: () => context.push('/doctor/statistics'),
              icon: const Icon(Icons.insights_outlined),
            ),
          IconButton(
            tooltip: 'Notifications',
            onPressed: () => context.push('/notifications'),
            icon: const Icon(Icons.notifications_outlined),
          ),
        ],
      ),
      body: SafeArea(child: child),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index < 0 ? 3 : index,
        onDestinationSelected: (i) => context.go('$prefix${routes[i]}'),
        destinations: List.generate(
          4,
          (i) => NavigationDestination(icon: Icon(icons[i]), label: labels[i]),
        ),
      ),
    );
  }
}
