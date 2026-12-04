# 🔧 Flutter CRM App - Complete Fix Guide

## ❌ Current Error:
```
MissingPluginException: No implementation found for method 
getRecentCallLogs on channel com.employeesim.monitoring/call_detection
```

## 🎯 समस्या:
1. Native Android code implement नहीं हुआ
2. Call log plugin की channel properly set नहीं है
3. Permissions सही नहीं हैं

---

## ✅ Complete Fix (Step by Step)

### Step 1: pubspec.yaml सही करो

```yaml
dependencies:
  flutter:
    sdk: flutter
  call_log: ^4.4.2
  permission_handler: ^11.4.4
  device_info_plus: ^9.1.1
  battery_plus: ^4.1.0
  connectivity_plus: ^5.0.1
  dio: ^5.3.1
  http: ^1.1.0
```

```bash
flutter pub get
```

---

### Step 2: Android Permissions Fix

**File: android/app/src/main/AndroidManifest.xml**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.employeesim.monitoring">

    <!-- ✅ Call Log Permissions -->
    <uses-permission android:name="android.permission.READ_CALL_LOG" />
    <uses-permission android:name="android.permission.READ_PHONE_STATE" />
    
    <!-- ✅ Recording Permissions -->
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    
    <!-- ✅ Network Permissions -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    
    <!-- ✅ Device Info -->
    <uses-permission android:name="android.permission.BATTERY_STATS" />
    <uses-permission android:name="android.permission.GET_ACCOUNTS" />
    
    <!-- ✅ File Storage -->
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />

    <application
        android:label="CRM Call Logs"
        android:icon="@mipmap/ic_launcher">
        
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:theme="@style/LaunchTheme"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:hardwareAccelerated="true"
            android:windowSoftInputMode="adjustResize">
            
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
        
        <meta-data
            android:name="flutterEmbedding"
            android:value="2" />
    </application>
</manifest>
```

---

### Step 3: Custom Native Android Channel

**File: android/app/src/main/kotlin/com/employeesim/monitoring/CallLogManager.kt**

```kotlin
package com.employeesim.monitoring

import android.content.Context
import android.database.Cursor
import android.provider.CallLog
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.embedding.engine.dart.DartExecutor
import io.flutter.plugin.common.MethodChannel

class CallLogManager(private val context: Context) {
    companion object {
        private const val CHANNEL = "com.employeesim.monitoring/call_detection"
    }

    fun setupChannel(flutterEngine: FlutterEngine) {
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "getRecentCallLogs" -> {
                        try {
                            val limit = call.argument<Int>("limit") ?: 50
                            val callLogs = getRecentCallLogs(limit)
                            result.success(callLogs)
                        } catch (e: Exception) {
                            result.error("ERROR", e.message, null)
                        }
                    }
                    "getDeviceId" -> {
                        val deviceId = android.provider.Settings.Secure.getString(
                            context.contentResolver,
                            android.provider.Settings.Secure.ANDROID_ID
                        )
                        result.success(deviceId)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun getRecentCallLogs(limit: Int): List<Map<String, Any>> {
        val callLogs = mutableListOf<Map<String, Any>>()
        
        try {
            val projection = arrayOf(
                CallLog.Calls._ID,
                CallLog.Calls.NUMBER,
                CallLog.Calls.CACHED_NAME,
                CallLog.Calls.TYPE,
                CallLog.Calls.DATE,
                CallLog.Calls.DURATION,
                CallLog.Calls.NEW
            )

            val cursor: Cursor? = context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                "${CallLog.Calls.DATE} DESC LIMIT $limit"
            )

            cursor?.use {
                while (it.moveToNext()) {
                    val idIndex = it.getColumnIndex(CallLog.Calls._ID)
                    val numberIndex = it.getColumnIndex(CallLog.Calls.NUMBER)
                    val nameIndex = it.getColumnIndex(CallLog.Calls.CACHED_NAME)
                    val typeIndex = it.getColumnIndex(CallLog.Calls.TYPE)
                    val dateIndex = it.getColumnIndex(CallLog.Calls.DATE)
                    val durationIndex = it.getColumnIndex(CallLog.Calls.DURATION)

                    val callLog = mapOf(
                        "callLogId" to it.getString(idIndex),
                        "phoneNumber" to it.getString(numberIndex),
                        "contactName" to (it.getString(nameIndex) ?: "Unknown"),
                        "callType" to mapCallType(it.getInt(typeIndex)),
                        "callStartTime" to it.getLong(dateIndex),
                        "duration" to it.getInt(durationIndex)
                    )
                    callLogs.add(callLog)
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }

        return callLogs
    }

    private fun mapCallType(type: Int): String {
        return when (type) {
            CallLog.Calls.INCOMING_TYPE -> "INCOMING"
            CallLog.Calls.OUTGOING_TYPE -> "OUTGOING"
            CallLog.Calls.MISSED_TYPE -> "MISSED"
            CallLog.Calls.REJECTED_TYPE -> "REJECTED"
            else -> "UNKNOWN"
        }
    }
}
```

---

### Step 4: MainActivity में Channel Setup करो

**File: android/app/src/main/kotlin/com/employeesim/monitoring/MainActivity.kt**

```kotlin
package com.employeesim.monitoring

import android.os.Build
import android.content.pm.PackageManager
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity: FlutterActivity() {
    companion object {
        private const val PERMISSION_REQUEST_CODE = 100
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        
        // Setup call log channel
        val callLogManager = CallLogManager(this)
        callLogManager.setupChannel(flutterEngine)
        
        // Request permissions
        requestPermissions()
    }

    private fun requestPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val permissions = arrayOf(
                android.Manifest.permission.READ_CALL_LOG,
                android.Manifest.permission.RECORD_AUDIO,
                android.Manifest.permission.INTERNET,
                android.Manifest.permission.ACCESS_NETWORK_STATE
            )

            val permissionsToRequest = permissions.filter {
                ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
            }

            if (permissionsToRequest.isNotEmpty()) {
                ActivityCompat.requestPermissions(
                    this,
                    permissionsToRequest.toTypedArray(),
                    PERMISSION_REQUEST_CODE
                )
            }
        }
    }
}
```

---

### Step 5: Flutter Service - Call Logs Fetch

**File: lib/services/native_call_log_service.dart**

```dart
import 'package:flutter/services.dart';

class NativeCallLogService {
  static const platform = MethodChannel('com.employeesim.monitoring/call_detection');

  Future<List<Map<String, dynamic>>> getRecentCallLogs({int limit = 50}) async {
    try {
      final result = await platform.invokeMethod<List>(
        'getRecentCallLogs',
        {'limit': limit},
      );

      if (result != null) {
        return List<Map<String, dynamic>>.from(
          result.map((x) => Map<String, dynamic>.from(x as Map))
        );
      }
      return [];
    } on PlatformException catch (e) {
      print('❌ Error getting call logs: ${e.message}');
      return [];
    }
  }

  Future<String> getDeviceId() async {
    try {
      final deviceId = await platform.invokeMethod<String>('getDeviceId');
      return deviceId ?? 'unknown';
    } on PlatformException catch (e) {
      print('❌ Error getting device id: ${e.message}');
      return 'unknown';
    }
  }
}
```

---

### Step 6: Updated API Service

**File: lib/services/api_service.dart**

```dart
import 'package:dio/dio.dart';

class ApiService {
  late Dio _dio;
  
  // ✅ आपका live server URL
  final String baseUrl = 'https://btpl1.ridealmobility.com/api';
  
  String? _token;

  ApiService() {
    _dio = Dio(BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 30),
      validateStatus: (status) => status! < 500,
    ));

    // Add logging interceptor
    _dio.interceptors.add(
      LogInterceptor(
        requestBody: true,
        responseBody: true,
        logPrint: (obj) => print('📡 API: $obj'),
      ),
    );
  }

  void setToken(String token) {
    _token = token;
    _dio.options.headers['Authorization'] = 'Bearer $token';
    print('✅ Token set for API calls');
  }

  // ✅ Call Logs Sync करो
  Future<bool> syncCallLogs({
    required String deviceId,
    required List<Map<String, dynamic>> callLogs,
    required bool isOnline,
    required String networkType,
    required int batteryLevel,
    required bool isCharging,
  }) async {
    try {
      print('🔄 Syncing ${callLogs.length} call logs...');

      final response = await _dio.post(
        '/mobile/call-logs/$deviceId/sync',
        data: {
          'callLogs': callLogs,
          'isOnline': isOnline,
          'networkType': networkType,
          'batteryLevel': batteryLevel,
          'isCharging': isCharging,
        },
      );

      if (response.statusCode == 200) {
        print('✅ Sync successful');
        return true;
      } else {
        print('❌ Sync failed: ${response.statusCode} - ${response.data}');
        return false;
      }
    } catch (e) {
      print('❌ Sync error: $e');
      return false;
    }
  }

  // ✅ Call Logs Fetch करो
  Future<List<Map<String, dynamic>>> getCallLogs(
    String deviceId, {
    int limit = 50,
  }) async {
    try {
      print('📞 Fetching call logs...');

      final response = await _dio.get(
        '/mobile/call-logs/$deviceId',
        queryParameters: {'limit': limit},
      );

      if (response.statusCode == 200 && response.data['success'] == true) {
        print('✅ Call logs fetched: ${response.data['count']} logs');
        return List<Map<String, dynamic>>.from(
          (response.data['callLogs'] ?? []).map((x) => Map<String, dynamic>.from(x))
        );
      }
      return [];
    } catch (e) {
      print('❌ Fetch error: $e');
      return [];
    }
  }
}
```

---

### Step 7: Updated Sync Manager

**File: lib/services/sync_manager.dart**

```dart
import 'dart:async';
import 'native_call_log_service.dart';
import 'api_service.dart';

class SyncManager {
  final NativeCallLogService _nativeService = NativeCallLogService();
  final ApiService _apiService;

  Timer? _syncTimer;
  bool _isSyncing = false;

  SyncManager(this._apiService);

  // ✅ Auto-sync शुरू करो
  void startAutoSync({int intervalMinutes = 30}) {
    print('⏱️ Starting auto-sync every $intervalMinutes minutes');
    
    // पहले तुरंत sync करो
    performSync();
    
    // फिर नियमित sync
    _syncTimer = Timer.periodic(
      Duration(minutes: intervalMinutes),
      (_) => performSync(),
    );
  }

  void stopAutoSync() {
    _syncTimer?.cancel();
    print('❌ Auto-sync stopped');
  }

  // ✅ Manual sync
  Future<bool> performSync() async {
    if (_isSyncing) {
      print('⏳ Sync already in progress...');
      return false;
    }

    _isSyncing = true;
    print('\n🔄 Starting manual sync...\n');

    try {
      // Get device ID
      final deviceId = await _nativeService.getDeviceId();
      print('📱 Device ID: $deviceId');

      // Get call logs from native Android
      final callLogs = await _nativeService.getRecentCallLogs(limit: 100);
      print('📞 Found ${callLogs.length} call logs from device');

      if (callLogs.isEmpty) {
        print('⚠️ No call logs found on device');
        _isSyncing = false;
        return true;
      }

      // Convert native format to API format
      final formattedLogs = callLogs.map((log) {
        return {
          'callLogId': log['callLogId'],
          'phoneNumber': log['phoneNumber'],
          'contactName': log['contactName'],
          'callType': log['callType'],
          'callStartTime': DateTime.fromMillisecondsSinceEpoch(
            log['callStartTime'] as int,
          ).toIso8601String(),
          'duration': log['duration'],
        };
      }).toList();

      print('📤 Formatted ${formattedLogs.length} logs for API');

      // Sync to server
      final syncSuccess = await _apiService.syncCallLogs(
        deviceId: deviceId,
        callLogs: formattedLogs,
        isOnline: true,
        networkType: '4G',
        batteryLevel: 85,
        isCharging: false,
      );

      if (syncSuccess) {
        print('✅ Sync completed successfully\n');
      } else {
        print('❌ Sync failed\n');
      }

      _isSyncing = false;
      return syncSuccess;
    } catch (e) {
      print('❌ Sync error: $e\n');
      _isSyncing = false;
      return false;
    }
  }

  void dispose() {
    stopAutoSync();
  }
}
```

---

### Step 8: Main App UI

**File: lib/main.dart**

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
      theme: ThemeData(
        primarySwatch: Colors.blue,
        useMaterial3: true,
      ),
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
  late ApiService _apiService;
  bool _isSyncing = false;
  List<Map<String, dynamic>> _callLogs = [];

  @override
  void initState() {
    super.initState();
    _initializeApp();
  }

  void _initializeApp() {
    _apiService = ApiService();
    
    // ✅ Token set करो (login के बाद)
    _apiService.setToken('YOUR_AUTH_TOKEN_HERE');
    
    _syncManager = SyncManager(_apiService);
    
    // Auto-sync शुरू करो
    _syncManager.startAutoSync(intervalMinutes: 30);
  }

  Future<void> _refreshCallLogs() async {
    setState(() => _isSyncing = true);
    
    final success = await _syncManager.performSync();
    
    if (success) {
      // Fetch call logs from server
      final logs = await _apiService.getCallLogs('device_id_here');
      setState(() => _callLogs = logs);
    }
    
    setState(() => _isSyncing = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('📞 Call Logs'),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _isSyncing ? null : _refreshCallLogs,
          ),
        ],
      ),
      body: _isSyncing
          ? const Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  CircularProgressIndicator(),
                  SizedBox(height: 16),
                  Text('Syncing call logs...'),
                ],
              ),
            )
          : _callLogs.isEmpty
              ? const Center(
                  child: Text('No call logs found. Pull down to refresh.'),
                )
              : ListView.builder(
                  itemCount: _callLogs.length,
                  itemBuilder: (context, index) {
                    final log = _callLogs[index];
                    return ListTile(
                      leading: _getCallTypeIcon(log['callType']),
                      title: Text(log['contactName'] ?? log['phoneNumber']),
                      subtitle: Text(
                        'Duration: ${log['duration']}s',
                      ),
                      trailing: Text(
                        _formatDate(log['callStartTime']),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    );
                  },
                ),
      floatingActionButton: FloatingActionButton(
        onPressed: _refreshCallLogs,
        child: const Icon(Icons.sync),
      ),
    );
  }

  Icon _getCallTypeIcon(String? type) {
    switch (type) {
      case 'INCOMING':
        return const Icon(Icons.call_received, color: Colors.green);
      case 'OUTGOING':
        return const Icon(Icons.call_made, color: Colors.blue);
      case 'MISSED':
        return const Icon(Icons.call_missed, color: Colors.red);
      default:
        return const Icon(Icons.call);
    }
  }

  String _formatDate(dynamic date) {
    if (date is String) {
      final dt = DateTime.parse(date);
      return '${dt.hour}:${dt.minute}';
    }
    return '';
  }

  @override
  void dispose() {
    _syncManager.dispose();
    super.dispose();
  }
}
```

---

## 🔧 Terminal Commands

```bash
# Clean and rebuild
flutter clean
flutter pub get

# Run with verbose output
flutter run -v

# Build release APK
flutter build apk --release
```

---

## ✅ Testing Checklist

- [ ] Permissions grant किए हैं app को?
- [ ] `AndroidManifest.xml` में सभी permissions हैं?
- [ ] Token set किया है API service में?
- [ ] Backend URL सही है?
- [ ] `MainActivity.kt` में `CallLogManager` setup है?
- [ ] App run करते हैं और "Total Calls" zero नहीं है?

---

## 🐛 Debug करते समय:

```dart
// lib/main.dart में add करो:
@override
void initState() {
  super.initState();
  
  // Debug logs
  print('🚀 App starting...');
  _nativeCallLogService.getRecentCallLogs().then((logs) {
    print('📞 Call logs: $logs');
  });
  
  _initializeApp();
}
```

---

**अब try करो! अगर फिर भी error आए तो exact error message बताओ!** 🚀
