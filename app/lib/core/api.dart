import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'models.dart';
import '../features/prescriptions/prescription_draft.dart';

class ApiFailure implements Exception {
  final String message;
  final int? status;
  const ApiFailure(this.message, [this.status]);
  @override
  String toString() => message;
}

class ApiClient {
  final Dio dio;
  String? token;
  Future<void> Function()? onUnauthorized;
  ApiClient({Dio? transport})
    : dio =
          transport ??
          Dio(
            BaseOptions(
              baseUrl: const String.fromEnvironment(
                'API_BASE_URL',
                defaultValue: 'http://10.228.33.203:4000/api',
              ),
              connectTimeout: const Duration(seconds: 12),
              receiveTimeout: const Duration(seconds: 20),
              sendTimeout: const Duration(seconds: 20),
            ),
          ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (kReleaseMode && options.uri.scheme != 'https') {
            handler.reject(
              DioException(
                requestOptions: options,
                error: const ApiFailure(
                  'Production requires an HTTPS API URL.',
                ),
              ),
            );
            return;
          }
          handler.next(options);
        },
      ),
    );
  }
  Future<dynamic> request(
    String path, {
    String method = 'GET',
    Json? body,
    Json? query,
  }) async {
    final requestToken = token;
    try {
      final response = await dio.request<dynamic>(
        path,
        data: body,
        queryParameters: query,
        options: Options(
          method: method,
          headers: {
            if (requestToken != null) 'Authorization': 'Bearer $requestToken',
          },
        ),
      );
      if (requestToken != null && token != requestToken) {
        throw const ApiFailure('Session changed. Please reload this screen.');
      }
      return response.data;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if (status == 401 && requestToken != null && token == requestToken) {
        await onUnauthorized?.call();
      }
      if (e.error is ApiFailure) throw e.error!;
      final data = e.response?.data;
      final fallback = switch (status) {
        401 => 'Your session expired. Please sign in again.',
        403 => 'You do not have permission for this action.',
        404 => 'This record is no longer available.',
        409 => 'The appointment changed. Refresh and try again.',
        503 => 'The server or database is unavailable. Please retry.',
        _ =>
          status == null
              ? 'Cannot reach MediGuard. Check your connection and API address, then retry.'
              : 'Request failed. Please retry.',
      };
      throw ApiFailure(
        data is Map && data['error'] is String ? data['error'] : fallback,
        status,
      );
    }
  }
}

/// Maps API contracts into domain objects; mutations never automatically retry.
class MediGuardRepository {
  final ApiClient api;
  MediGuardRepository(this.api);
  Future<List<T>> _list<T>(
    String path,
    T Function(Json) parse, {
    Json? query,
  }) async => (await api.request(path, query: query) as List)
      .map((j) => parse(Map<String, dynamic>.from(j)))
      .toList();
  Future<List<Prescription>> prescriptions([String? patientId]) => _list(
    patientId == null
        ? '/prescriptions/mine'
        : '/doctor/patients/$patientId/prescriptions',
    Prescription.fromJson,
  );
  Future<List<DoseRecord>> doses({bool history = false}) =>
      _list(history ? '/doses/history' : '/doses/today', DoseRecord.fromJson);
  final Set<String> _marking = {};
  Future<DoseRecord> markTaken(DoseRecord dose) async {
    if (!_marking.add(dose.id)) {
      throw const ApiFailure('This dose is already being saved.');
    }
    try {
      return dose.marked(
        await api.request('/doses/${dose.id}/taken', method: 'PATCH'),
      );
    } finally {
      _marking.remove(dose.id);
    }
  }

  Future<List<Appointment>> appointments(AppDate date) =>
      _list('/appointments', Appointment.fromJson, query: {'date': '$date'});
  Future<void> updateAppointment(String id, String status) async {
    await api.request(
      '/appointments/$id/status',
      method: 'PATCH',
      body: {'status': status},
    );
  }

  Future<List<Patient>> patients({String? search}) => _list(
    search == null ? '/doctor/patients' : '/patients',
    Patient.fromJson,
    query: search == null ? null : {'search': search},
  );
  Future<List<FollowUp>> followUps() =>
      _list('/doctor/follow-ups', FollowUp.fromJson);
  Future<List<AppNotification>> notifications() =>
      _list('/notifications', AppNotification.fromJson);
  Future<DoctorStatistics> statistics() async =>
      DoctorStatistics.fromJson(await api.request('/doctor/statistics'));
  Future<String> createPrescription(PrescriptionDraft draft) async {
    final error = draft.validate();
    if (error != null) throw ApiFailure(error);
    final response = await api.request(
      '/prescriptions',
      method: 'POST',
      body: draft.toJson(),
    );
    return response['id'] as String;
  }
}
