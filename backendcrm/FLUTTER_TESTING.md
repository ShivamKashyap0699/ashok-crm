# Flutter CRM - Postman Testing Guide

## 📋 API Testing Steps

### 1️⃣ **Login करो और Token प्राप्त करो**

```
POST /api/auth/login
Content-Type: application/json

{
  "email": "agent@company.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "_id": "user_id_123",
    "name": "Agent Name",
    "email": "agent@company.com"
  }
}
```

**Token को copy करो** - सभी API calls में use करेंगे!

---

### 2️⃣ **Device Profile Create करो**

```
POST /api/mobile/devices
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
Content-Type: application/json

{
  "deviceId": "e4af5953876543210",
  "deviceName": "Moto G50",
  "osVersion": "12.0",
  "appVersion": "1.0.0",
  "phoneNumber": "+919876543210",
  "simSlot": 1,
  "simOperator": "Jio"
}
```

---

### 3️⃣ **Call Logs Sync करो**

```
POST /api/mobile/call-logs/e4af5953876543210/sync
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
Content-Type: application/json

{
  "callLogs": [
    {
      "callLogId": "12345",
      "phoneNumber": "+919876543210",
      "contactName": "John Doe",
      "callType": "INCOMING",
      "callStartTime": "2026-05-21T10:30:00Z",
      "callEndTime": "2026-05-21T10:35:00Z",
      "duration": 300,
      "simSlot": 1
    },
    {
      "callLogId": "12346",
      "phoneNumber": "+919988776655",
      "contactName": "Jane Smith",
      "callType": "OUTGOING",
      "callStartTime": "2026-05-21T11:00:00Z",
      "callEndTime": "2026-05-21T11:02:30Z",
      "duration": 150,
      "simSlot": 1
    }
  ],
  "isOnline": true,
  "networkType": "4G",
  "batteryLevel": 85,
  "isCharging": false
}
```

**Response:**
```json
{
  "success": true,
  "message": "Call logs synced successfully",
  "syncLog": {
    "id": "sync_id_12345",
    "recordsProcessed": 2,
    "recordsFailed": 0,
    "status": "COMPLETED"
  }
}
```

---

### 4️⃣ **Call Logs Fetch करो**

```
GET /api/mobile/call-logs/e4af5953876543210?limit=50&skip=0&callType=INCOMING
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

**Response:**
```json
{
  "success": true,
  "total": 2,
  "count": 2,
  "callLogs": [
    {
      "_id": "log_id_1",
      "phoneNumber": "+919876543210",
      "contactName": "John Doe",
      "callType": "INCOMING",
      "callStartTime": "2026-05-21T10:30:00Z",
      "duration": 300,
      "recordingStatus": "PENDING"
    },
    {
      "_id": "log_id_2",
      "phoneNumber": "+919988776655",
      "contactName": "Jane Smith",
      "callType": "OUTGOING",
      "callStartTime": "2026-05-21T11:00:00Z",
      "duration": 150,
      "recordingStatus": "PENDING"
    }
  ]
}
```

---

### 5️⃣ **Recording Upload करो**

```
POST /api/recordings/upload
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
Content-Type: multipart/form-data

form-data:
  - file: [select audio file .m4a/.mp3/.wav]
  - callLogId: "log_id_1"
  - metadata: {"duration": 300}
```

**Response:**
```json
{
  "success": true,
  "message": "Recording uploaded successfully",
  "recording": {
    "id": "rec_id_123",
    "fileName": "recording_1234567890_abc.m4a",
    "size": 2048000,
    "url": "/uploads/recordings/recording_1234567890_abc.m4a"
  }
}
```

---

### 6️⃣ **Recording Status Update करो**

```
PUT /api/mobile/call-logs/log_id_1/recording-status
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
Content-Type: application/json

{
  "recordingStatus": "RECORDED",
  "recordingPath": "/data/user/0/com.app/files/recording_123.m4a",
  "recordingSize": 2048000,
  "recordingDuration": 300
}
```

---

### 7️⃣ **Recording Download करो**

```
GET /api/recordings/rec_id_123/download
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

या Stream करो:
```
GET /api/recordings/rec_id_123/stream
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

---

## 🧪 cURL Commands (Terminal में Test करो)

### Get Token:
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "agent@company.com",
    "password": "password123"
  }'
```

### Sync Call Logs:
```bash
curl -X POST http://localhost:5000/api/mobile/call-logs/device_id_123/sync \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "callLogs": [{
      "callLogId": "12345",
      "phoneNumber": "+919876543210",
      "callType": "INCOMING",
      "callStartTime": "2026-05-21T10:30:00Z",
      "duration": 300
    }],
    "isOnline": true,
    "networkType": "4G",
    "batteryLevel": 85,
    "isCharging": false
  }'
```

### Upload Recording:
```bash
curl -X POST http://localhost:5000/api/recordings/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@/path/to/recording.m4a" \
  -F "callLogId=log_id_1" \
  -F "metadata={\"duration\": 300}"
```

---

## 🎯 Flutter Integration Steps

### Step 1: Copy Flutter files
```
lib/
├── models/
│   └── call_log_model.dart
├── services/
│   ├── api_service.dart
│   ├── call_log_service.dart
│   ├── device_info_service.dart
│   ├── recording_service.dart
│   └── sync_manager.dart
└── main.dart
```

### Step 2: Set Server URL
```dart
// In lib/services/api_service.dart
final String baseUrl = 'http://YOUR_SERVER_IP:5000/api';
```

### Step 3: Add Token After Login
```dart
// After successful login
final apiService = ApiService();
apiService.setToken(loginResponse.token);

final syncManager = SyncManager(apiService);
syncManager.startAutoSync(intervalMinutes: 30);
```

### Step 4: Run App
```bash
flutter pub get
flutter run
```

---

## ✅ Expected Flow

1. User logs in
2. Device ID प्राप्त होती है
3. हर 30 मिनट में automatically call logs sync होते हैं
4. Call logs display होते हैं
5. Recording शुरू/बंद होती है
6. Recording server को upload होती है
7. Real-time updates Socket.IO से आते हैं

---

**अगर कोई error आए तो बताओ!** 🚀
