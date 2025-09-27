# Google Calendar Integration Setup Guide

Your Chrome extension has been enhanced with Google Calendar integration! Here's how to set it up:

## Prerequisites

1. **Google Cloud Console Setup**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select an existing one
   - Enable the Google Calendar API
   - Create OAuth 2.0 credentials

2. **OAuth Configuration**
   - In Google Cloud Console, go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client IDs"
   - Choose "Chrome extension" as the application type
   - Add your extension ID (found in `chrome://extensions/` when in developer mode)
   - Download the credentials JSON file

## Setup Steps

### 1. Update Manifest Configuration

Replace `YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com` in `manifest.json` with your actual client ID from the Google Cloud Console.

```json
"oauth2": {
  "client_id": "your-actual-client-id.apps.googleusercontent.com",
  "scopes": [
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.tasks.readonly"
  ]
}
```

### 2. Install and Test

1. Load the extension in Chrome (Developer mode → Load unpacked)
2. Click the extension icon to open the popup
3. Click "Connect Google Calendar" to authenticate
4. Grant permissions when prompted
5. Click "Sync Calendar" to fetch your events

## Features Added

### 🗓️ Calendar Integration
- **Sync Google Calendar Events**: Automatically fetch events from your primary calendar
- **Event Display**: Calendar events appear as tasks with special styling
- **Event Details**: Shows location, attendees, and all-day event indicators
- **Smart Filtering**: Filter to show only calendar events

### 🔄 Sync Options
- **Manual Sync**: Click "Sync Calendar" to fetch latest events
- **Auto Sync**: Enable automatic syncing every 30 minutes
- **Settings**: Configure which events to include (all-day events, etc.)

### 🎨 Visual Enhancements
- **Calendar Task Styling**: Calendar events have a green border and calendar emoji
- **Event Metadata**: Display location (📍) and attendee count (👥)
- **All-Day Indicators**: Clearly mark all-day events

### 🔐 Security & Privacy
- **OAuth Authentication**: Secure Google account connection
- **Read-Only Access**: Extension only reads calendar data, never modifies
- **Local Storage**: Calendar data is stored locally in your browser
- **Sign Out**: Easily disconnect and clear stored data

## Usage

1. **Connect**: Click "Connect Google Calendar" to authenticate
2. **Sync**: Click "Sync Calendar" to fetch your events
3. **View**: Calendar events appear in your task list with special styling
4. **Filter**: Use the "Calendar" filter to show only calendar events
5. **Manage**: Enable auto-sync and configure settings as needed

## Troubleshooting

### Authentication Issues
- Ensure your client ID is correctly set in `manifest.json`
- Check that the Google Calendar API is enabled in Google Cloud Console
- Verify your extension ID matches the one in OAuth credentials

### Sync Issues
- Check your internet connection
- Ensure you have calendar events in the selected time range
- Try signing out and reconnecting

### Permission Issues
- Make sure you granted all requested permissions during OAuth flow
- Check that your Google account has access to the calendars you want to sync

## API Limits

Google Calendar API has usage limits:
- **Quota**: 1,000,000 queries per day
- **Rate Limit**: 100 requests per 100 seconds per user
- The extension is designed to be efficient and stay within these limits

## Privacy Note

- The extension only reads your calendar data
- No data is sent to external servers
- All calendar data is stored locally in your browser
- You can sign out at any time to clear stored data

## Support

If you encounter issues:
1. Check the browser console for error messages
2. Verify your Google Cloud Console setup
3. Ensure all permissions are granted
4. Try reloading the extension

Enjoy your enhanced task management with Google Calendar integration! 🎉
