import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../core/api.dart';
import '../../core/models.dart';
import '../reminders/reminders.dart';

abstract interface class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();
}

class SecureTokenStore implements TokenStore {
  final FlutterSecureStorage storage = const FlutterSecureStorage();
  @override
  Future<String?> read() => storage.read(key: 'mediguard_token');
  @override
  Future<void> write(String token) =>
      storage.write(key: 'mediguard_token', value: token);
  @override
  Future<void> clear() => storage.delete(key: 'mediguard_token');
}

class SessionController extends ChangeNotifier {
  final ApiClient api;
  final TokenStore storage;
  final ReminderService reminders;
  User? user;
  bool restoring = true;
  String? message;
  SessionController(this.api, this.storage, this.reminders) {
    api.onUnauthorized = () => logout(expired: true);
  }
  Future<void> restore() async {
    restoring = true;
    message = null;
    notifyListeners();
    try {
      api.token = await storage.read();
      if (api.token != null) {
        final restored = User.fromJson(await api.request('/auth/me'));
        if (!restored.supported) {
          await logout();
          message = 'Use the web app for receptionist accounts.';
        } else {
          user = restored;
          reminders.activate(restored.id);
        }
      } else {
        await reminders.clear();
      }
    } catch (e) {
      message = e.toString();
    } finally {
      restoring = false;
      notifyListeners();
    }
  }

  Future<void> login(String login, String password, String role) async {
    await logout();
    final data = await api.request(
      '/auth/login',
      method: 'POST',
      body: {'login': login.trim(), 'password': password, 'role': role},
    );
    final authenticated = User.fromJson(data['user']);
    if (!authenticated.supported) {
      throw const ApiFailure('This role is supported in the web app only.');
    }
    await storage.write(data['token']);
    api.token = data['token'];
    user = authenticated;
    message = null;
    reminders.activate(authenticated.id);
    notifyListeners();
  }

  Future<void> updateProfile(String name, String phone) async {
    user = User.fromJson(
      await api.request(
        '/auth/me',
        method: 'PATCH',
        body: {'fullName': name.trim(), 'phone': phone.trim()},
      ),
    );
    notifyListeners();
  }

  Future<void> changePassword(String current, String next) async {
    await api.request(
      '/auth/password',
      method: 'PATCH',
      body: {'currentPassword': current, 'newPassword': next},
    );
  }

  Future<User> refreshProfile() async {
    final refreshed = User.fromJson(await api.request('/auth/me'));
    user = refreshed;
    notifyListeners();
    return refreshed;
  }

  Future<void> logout({bool expired = false}) async {
    api.token = null;
    user = null;
    message = expired ? 'Your session expired. Please sign in again.' : null;
    notifyListeners();
    // Both cleanups are attempted even if a platform operation fails.
    try {
      await storage.clear();
    } finally {
      await reminders.clear();
    }
  }
}

String? roleRedirect(User? user, bool restoring, String path) {
  if (restoring) return path == '/loading' ? null : '/loading';
  if (user == null) return path == '/login' ? null : '/login';
  final home = user.isDoctor ? '/doctor/queue' : '/patient/treatments';
  if (path == '/login' || path == '/loading' || path == '/') return home;
  if (path.startsWith('/doctor') && !user.isDoctor ||
      path.startsWith('/patient') && user.isDoctor) {
    return home;
  }
  return null;
}
