# Flutter CRM App Integration Guide

## 📱 Call Logs & Recording Sync

### Setup करें:

#### 1. pubspec.yaml में add करो:
```yaml
dependencies:
  flutter:
    sdk: flutter
  http: ^1.1.0
  socket_io_client: ^2.0.2
  call_log: ^4.4.2
  permission_handler: ^11.4.4
  device_info_plus: ^9.1.1
  battery_plus: ^4.1.0
  connectivity_plus: ^5.0.1
  record: ^4.4.4
  path_provider: ^2.1.1
  dio: ^5.3.1
```

#### 2. Android Permissions (AndroidManifest.xml):
```xml
<uses-permission android:name="android.permission.READ_CALL_LOG" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.BATTERY_STATS" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
```

---

## 🔧 Implementation Files

### 1. **lib/models/call_log_model.dart**
```dart
class CallLogModel {
  final String callLogId;
  final String phoneNumber;
  final String? contactName;
  final String callType; // INCOMING, OUTGOING, MISSED, REJECTED
  final DateTime callStartTime;
  final DateTime? callEndTime;
  final int duration; // seconds

  CallLogModel({
    required this.callLogId,
    required this.phoneNumber,
    this.contactName,
    required this.callType,
    required this.callStartTime,
    this.callEndTime,
    required this.duration,
  });

  Map<String, dynamic> toJson() => {
    'callLogId': callLogId,
    'phoneNumber': phoneNumber,
    'contactName': contactName,
    'callType': callType,
    'callStartTime': callStartTime.toIso8601String(),
    'callEndTime': callEndTime?.toIso8601String(),
    'duration': duration,
  };
}
```

### 2. **lib/services/call_log_service.dart**
```dart
import 'package:call_log/call_log.dart';
import '../models/call_log_model.dart';

class CallLogService {
  Future<List<CallLogModel>> getCallLogs({int limit = 50}) async {
    try {
      Iterable<CallLogEntry> entries = await CallLog.query(
        limit: limit,
        orderingBy: OrderingBy.date,
      );

      return entries.map((entry) {
        return CallLogModel(
          callLogId: entry.id.toString(),
          phoneNumber: entry.number ?? 'Unknown',
          contactName: entry.name,
          callType: _mapCallType(entry.callType),
          callStartTime: DateTime.fromMillisecondsSinceEpoch(entry.timestamp ?? 0),
          callEndTime: DateTime.fromMillisecondsSinceEpoch(
            (entry.timestamp ?? 0) + ((entry.duration ?? 0) * 1000)
          ),
          duration: entry.duration ?? 0,
        );
      }).toList();
    } catch (e) {
      print('Error fetching call logs: $e');
      return [];
    }
  }

  String _mapCallType(CallType? type) {
    switch (type) {
      case CallType.incoming:
        return 'INCOMING';
      case CallType.outgoing:
        return 'OUTGOING';
      case CallType.missed:
        return 'MISSED';
      case CallType.rejected:
        return 'REJECTED';
      default:
        return 'UNKNOWN';
    }
  }
}
```

### 3. **lib/services/device_info_service.dart**
```dart
import 'package:device_info_plus/device_info_plus.dart';
import 'package:battery_plus/battery_plus.dart';
import 'package:connectivity_plus/connectivity_plus.dart';

class DeviceInfoService {
  final DeviceInfoPlugin _deviceInfo = DeviceInfoPlugin();
  final Battery _battery = Battery();
  final Connectivity _connectivity = Connectivity();

  Future<String> getDeviceId() async {
    final androidInfo = await _deviceInfo.androidInfo;
    return androidInfo.id; // Unique device ID
  }

  Future<int> getBatteryLevel() async {
    return await _battery.batteryLevel;
  }

  Future<bool> isCharging() async {
    final state = await _battery.batteryState;
    return state == BatteryState.charging;
  }

  Future<String> getNetworkType() async {
    final result = await _connectivity.checkConnectivity();
    if (result.contains(ConnectivityResult.wifi)) {
      return 'WiFi';
    } else if (result.contains(ConnectivityResult.mobile)) {
      return '4G'; // या 5G/3G
    } else if (result.contains(ConnectivityResult.ethernet)) {
      return 'Ethernet';
    }
    return 'Unknown';
  }

  Future<bool> isOnline() async {
    final result = await _connectivity.checkConnectivity();
    return !result.contains(ConnectivityResult.none);
  }
}
```

### 4. **lib/services/api_service.dart**
```dart
import 'package:dio/dio.dart';
import 'package:path_provider/path_provider.dart';
import '../models/call_log_model.dart';

class ApiService {
  late Dio _dio;
  final String baseUrl = 'http://your_server.com/api'; // बदलो!
  String? _token;

  ApiService() {
    _dio = Dio(BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 30),
    ));
  }

  void setToken(String token) {
    _token = token;
    _dio.options.headers['Authorization'] = 'Bearer $token';
  }

  // ✅ Call Logs को Sync करो
  Future<bool> syncCallLogs({
    required String deviceId,
    required List<CallLogModel> callLogs,
    required bool isOnline,
    required String networkType,
    required int batteryLevel,
    required bool isCharging,
  }) async {
    try {
      final response = await _dio.post(
        '/mobile/call-logs/$deviceId/sync',
        data: {
          'callLogs': callLogs.map((log) => log.toJson()).toList(),
          'isOnline': isOnline,
          'networkType': networkType,
          'batteryLevel': batteryLevel,
          'isCharging': isCharging,
        },
      );

      return response.statusCode == 200 && response.data['success'] == true;
    } catch (e) {
      print('Sync error: $e');
      return false;
    }
  }

  // ✅ Call Logs fetch करो
  Future<List<CallLogModel>> getCallLogs(String deviceId, {int limit = 50}) async {
    try {
      final response = await _dio.get(
        '/mobile/call-logs/$deviceId',
        queryParameters: {'limit': limit},
      );

      if (response.statusCode == 200 && response.data['success'] == true) {
        List<dynamic> logs = response.data['callLogs'] ?? [];
        return logs.map((log) => CallLogModel(
          callLogId: log['_id'],
          phoneNumber: log['phoneNumber'],
          contactName: log['contactName'],
          callType: log['callType'],
          callStartTime: DateTime.parse(log['callStartTime']),
          callEndTime: log['callEndTime'] != null 
              ? DateTime.parse(log['callEndTime']) 
              : null,
          duration: log['duration'],
        )).toList();
      }
      return [];
    } catch (e) {
      print('Fetch error: $e');
      return [];
    }
  }

  // ✅ Recording upload करो
  Future<bool> uploadRecording({
    required String recordingPath,
    required String callLogId,
    required int duration,
  }) async {
    try {
      FormData formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(
          recordingPath,
          filename: 'recording_${DateTime.now().millisecondsSinceEpoch}.m4a',
        ),
        'callLogId': callLogId,
        'metadata': {'duration': duration},
      });

      final response = await _dio.post(
        '/recordings/upload',
        data: formData,
      );

      return response.statusCode == 201 && response.data['success'] == true;
    } catch (e) {
      print('Upload error: $e');
      return false;
    }
  }

  // ✅ Recording status update करो
  Future<bool> updateRecordingStatus({
    required String callLogId,
    required String recordingStatus,
    required String? recordingPath,
    required int? recordingSize,
    required int? recordingDuration,
  }) async {
    try {
      final response = await _dio.put(
        '/mobile/call-logs/$callLogId/recording-status',
        data: {
          'recordingStatus': recordingStatus,
          'recordingPath': recordingPath,
          'recordingSize': recordingSize,
          'recordingDuration': recordingDuration,
        },
      );

      return response.statusCode == 200 && response.data['success'] == true;
    } catch (e) {
      print('Status update error: $e');
      return false;
    }
  }
}
```

### 5. **lib/services/recording_service.dart**
```dart
import 'package:record/record.dart';
import 'package:path_provider/path_provider.dart';
import 'dart:io';

class RecordingService {
  late AudioRecorder _audioRecorder;
  String? _recordingPath;
  bool _isRecording = false;

  RecordingService() {
    _audioRecorder = AudioRecorder();
  }

  Future<bool> startRecording() async {
    try {
      bool hasPermission = await _audioRecorder.hasPermission();
      if (!hasPermission) {
        return false;
      }

      final directory = await getApplicationDocumentsDirectory();
      _recordingPath = '${directory.path}/recording_${DateTime.now().millisecondsSinceEpoch}.m4a';

      await _audioRecorder.start(
        const RecordConfig(encoder: AudioEncoder.aacLc),
        path: _recordingPath!,
      );

      _isRecording = true;
      return true;
    } catch (e) {
      print('Recording start error: $e');
      return false;
    }
  }

  Future<Map<String, dynamic>?> stopRecording() async {
    try {
      if (!_isRecording) return null;

      await _audioRecorder.stop();
      _isRecording = false;

      if (_recordingPath != null && File(_recordingPath!).existsSync()) {
        final fileSize = await File(_recordingPath!).length();
        return {
          'path': _recordingPath,
          'size': fileSize,
          'duration': await _getRecordingDuration(_recordingPath!),
        };
      }
      return null;
    } catch (e) {
      print('Recording stop error: $e');
      return null;
    }
  }

  Future<int> _getRecordingDuration(String path) async {
    // Audio duration निकालो (simple: file size based estimate)
    try {
      final file = File(path);
      final fileSize = await file.length();
      // Approximate: 128kbps = 16000 bytes/sec
      return (fileSize / 16000).toInt();
    } catch (e) {
      return 0;
    }
  }

  bool get isRecording => _isRecording;
}
```

### 6. **lib/services/sync_manager.dart**
```dart
import 'dart:async';
import 'call_log_service.dart';
import 'device_info_service.dart';
import 'api_service.dart';
import 'recording_service.dart';

class SyncManager {
  final CallLogService _callLogService = CallLogService();
  final DeviceInfoService _deviceInfoService = DeviceInfoService();
  final ApiService _apiService;
  final RecordingService _recordingService = RecordingService();

  Timer? _syncTimer;
  bool _isSyncing = false;

  SyncManager(this._apiService);

  // ✅ Auto-sync हर 30 मिनट में
  void startAutoSync({int intervalMinutes = 30}) {
    _syncTimer = Timer.periodic(
      Duration(minutes: intervalMinutes),
      (_) => performSync(),
    );
    print('✅ Auto-sync started every $intervalMinutes minutes');
  }

  void stopAutoSync() {
    _syncTimer?.cancel();
    print('❌ Auto-sync stopped');
  }

  // ✅ Manual sync trigger करो
  Future<bool> performSync() async {
    if (_isSyncing) return false;
    _isSyncing = true;

    try {
      print('🔄 Starting sync...');

      // Device info fetch करो
      final deviceId = await _deviceInfoService.getDeviceId();
      final isOnline = await _deviceInfoService.isOnline();
      final networkType = await _deviceInfoService.getNetworkType();
      final batteryLevel = await _deviceInfoService.getBatteryLevel();
      final isCharging = await _deviceInfoService.isCharging();

      // Call logs fetch करो
      final callLogs = await _callLogService.getCallLogs(limit: 100);
      print('📞 Found ${callLogs.length} call logs');

      if (callLogs.isEmpty) {
        _isSyncing = false;
        return true;
      }

      // Server को sync करो
      final syncSuccess = await _apiService.syncCallLogs(
        deviceId: deviceId,
        callLogs: callLogs,
        isOnline: isOnline,
        networkType: networkType,
        batteryLevel: batteryLevel,
        isCharging: isCharging,
      );

      if (syncSuccess) {
        print('✅ Sync completed successfully');
      } else {
        print('❌ Sync failed');
      }

      _isSyncing = false;
      return syncSuccess;
    } catch (e) {
      print('❌ Sync error: $e');
      _isSyncing = false;
      return false;
    }
  }

  Future<void> recordAndUploadCall({
    required String callLogId,
  }) async {
    try {
      // Recording start करो
      final recordingStarted = await _recordingService.startRecording();
      if (!recordingStarted) {
        print('❌ Recording failed to start');
        return;
      }

      print('🎙️ Recording started for call $callLogId');
      
      // यहाँ call खत्म होने का wait करो (UI से control)
    } catch (e) {
      print('Recording error: $e');
    }
  }

  Future<bool> stopAndUploadRecording({
    required String callLogId,
  }) async {
    try {
      final recordingData = await _recordingService.stopRecording();
      if (recordingData == null) {
        print('❌ Recording not found');
        return false;
      }

      print('⏹️ Recording stopped, uploading...');

      // Status को RECORDED में बदलो
      await _apiService.updateRecordingStatus(
        callLogId: callLogId,
        recordingStatus: 'RECORDED',
        recordingPath: recordingData['path'],
        recordingSize: recordingData['size'],
        recordingDuration: recordingData['duration'],
      );

      // Server को upload करो
      final uploadSuccess = await _apiService.uploadRecording(
        recordingPath: recordingData['path'],
        callLogId: callLogId,
        duration: recordingData['duration'],
      );

      if (uploadSuccess) {
        print('✅ Recording uploaded successfully');
      } else {
        print('❌ Recording upload failed');
      }

      return uploadSuccess;
    } catch (e) {
      print('Upload error: $e');
      return false;
    }
  }

  void dispose() {
    stopAutoSync();
  }
}
```

### 7. **lib/main.dart (Example Usage)**
```dart
import 'package:flutter/material.dart';
import 'services/api_service.dart';
import 'services/sync_manager.dart';

void main() {
  runApp(const CRMApp());
}

class CRMApp extends StatelessWidget {
  const CRMApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'CRM Call Logs',
      home: const CallLogsScreen(),
    );
  }
}

class CallLogsScreen extends StatefulWidget {
  const CallLogsScreen({Key? key}) : super(key: key);

  @override
  State<CallLogsScreen> createState() => _CallLogsScreenState();
}

class _CallLogsScreenState extends State<CallLogsScreen> {
  late SyncManager _syncManager;
  bool _isSyncing = false;

  @override
  void initState() {
    super.initState();
    _initializeSync();
  }

  void _initializeSync() {
    final apiService = ApiService();
    // Token set करो जब login हो
    apiService.setToken('YOUR_AUTH_TOKEN_HERE');
    
    _syncManager = SyncManager(apiService);
    // Auto-sync शुरू करो हर 30 मिनट में
    _syncManager.startAutoSync(intervalMinutes: 30);
  }

  Future<void> _manualSync() async {
    setState(() => _isSyncing = true);
    final success = await _syncManager.performSync();
    setState(() => _isSyncing = false);
    
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(success ? '✅ Sync successful' : '❌ Sync failed')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Call Logs'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _isSyncing ? null : _manualSync,
          ),
        ],
      ),
      body: _isSyncing
          ? const Center(child: CircularProgressIndicator())
          : const Center(child: Text('Call logs synced automatically')),
    );
  }

  @override
  void dispose() {
    _syncManager.dispose();
    super.dispose();
  }
}
```

---

## 🚀 Quick Start

1. **pubspec.yaml update करो**
2. **Android permissions add करो**
3. **API service में base URL set करो**
4. **Token set करो after login**
5. **Auto-sync start करो**

```dart
// After successful login:
final apiService = ApiService();
apiService.setToken(authToken);

final syncManager = SyncManager(apiService);
syncManager.startAutoSync(intervalMinutes: 30);
```

---

**क्या पूरी files folder में add करूँ या specific part बताओ?**
