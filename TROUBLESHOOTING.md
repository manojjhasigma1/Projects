# Google Calendar Authentication Troubleshooting

## Common Authentication Errors and Solutions

### Error: "Failed to get auth token"

This error typically occurs due to OAuth configuration issues. Here's how to fix it:

## Step-by-Step Troubleshooting

### 1. Verify Google Cloud Console Setup

**Check your OAuth 2.0 Client ID:**
- Go to [Google Cloud Console](https://console.cloud.google.com/)
- Navigate to "APIs & Services" → "Credentials"
- Find your OAuth 2.0 Client ID
- Ensure it's configured for "Chrome extension"

**Verify Extension ID:**
1. Go to `chrome://extensions/`
2. Enable "Developer mode" (top right toggle)
3. Find your extension and copy the Extension ID
4. In Google Cloud Console, add this Extension ID to your OAuth credentials

### 2. Check API Enablement

**Enable Required APIs:**
- Google Calendar API
- Google Tasks API (optional)

**Steps:**
1. Go to "APIs & Services" → "Library"
2. Search for "Google Calendar API"
3. Click "Enable"
4. Repeat for "Google Tasks API" if needed

### 3. Verify Manifest Configuration

**Check your `manifest.json`:**
```json
{
  "permissions": [
    "identity",
    "https://www.googleapis.com/*"
  ],
  "oauth2": {
    "client_id": "your-client-id.apps.googleusercontent.com",
    "scopes": [
      "https://www.googleapis.com/auth/calendar.readonly",
      "https://www.googleapis.com/auth/calendar.tasks.readonly"
    ]
  }
}
```

### 4. Test the Setup

**Run Diagnostics:**
1. Open the extension popup
2. Open browser console (F12)
3. Click "Connect Google Calendar"
4. Check console for diagnostic information

**Expected Console Output:**
```
Calendar API Diagnostics: {
  chromeIdentity: true,
  manifest: {...},
  permissions: [...],
  clientId: "your-client-id.apps.googleusercontent.com"
}
```

### 5. Common Issues and Fixes

#### Issue: "Chrome identity API not available"
**Solution:** Ensure `"identity"` permission is in manifest.json

#### Issue: "No token received from Google OAuth"
**Solution:** 
- Check that your Extension ID matches in Google Cloud Console
- Verify the OAuth consent screen is configured
- Ensure the API is enabled

#### Issue: "Permission denied"
**Solution:**
- Check OAuth scopes in manifest.json
- Verify API is enabled in Google Cloud Console
- Ensure your Google account has access to the calendar

#### Issue: "Network error"
**Solution:**
- Check internet connection
- Verify `https://www.googleapis.com/*` permission in manifest
- Try refreshing the extension

### 6. OAuth Consent Screen Setup

**If you haven't set up the OAuth consent screen:**
1. Go to "APIs & Services" → "OAuth consent screen"
2. Choose "External" user type
3. Fill in required fields:
   - App name: "Your Extension Name"
   - User support email: Your email
   - Developer contact: Your email
4. Add scopes:
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/calendar.tasks.readonly`
5. Add test users (your Google account)

### 7. Testing Steps

1. **Reload Extension:**
   - Go to `chrome://extensions/`
   - Click the refresh icon on your extension

2. **Clear Browser Data:**
   - Clear cookies and site data for Google
   - Or use incognito mode for testing

3. **Test Authentication:**
   - Open extension popup
   - Click "Connect Google Calendar"
   - Check console for detailed error messages

### 8. Debug Information

**Check Console Logs:** 
- Open browser console (F12)
- Look for detailed error messages
- The enhanced error handling will show specific issues

**Verify Permissions:**
- Check that all required permissions are granted
- Ensure the extension is not blocked by browser security

### 9. Alternative Testing Method

**Test with a Simple OAuth Flow:**
1. Create a minimal test extension
2. Use only the identity permission
3. Test basic OAuth flow
4. Gradually add calendar functionality

### 10. Still Having Issues?

**Check These:**
- [ ] Extension ID matches in Google Cloud Console
- [ ] OAuth consent screen is configured
- [ ] Google Calendar API is enabled
- [ ] All required permissions are in manifest.json
- [ ] Client ID is correct in manifest.json
- [ ] Extension is reloaded after changes
- [ ] Browser cache is cleared

**Get More Help:**
- Check the browser console for detailed error messages
- Verify your Google Cloud Console setup
- Test with a different Google account
- Try in incognito mode

## Quick Fix Checklist

1. ✅ Update Extension ID in Google Cloud Console
2. ✅ Enable Google Calendar API
3. ✅ Configure OAuth consent screen
4. ✅ Reload the extension
5. ✅ Test in browser console
6. ✅ Check error messages for specific issues

The enhanced error handling will now provide more specific information about what's going wrong. Check the browser console for detailed diagnostic information when you try to connect.
