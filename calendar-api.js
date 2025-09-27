// calendar-api.js - Google Calendar integration
const CALENDAR_STORAGE_KEY = 'calendar_data_v1';
const CALENDAR_SYNC_KEY = 'calendar_sync_settings';

/**
 * Google Calendar API integration for Chrome Extension
 * Handles OAuth authentication and fetching calendar data
 */

class CalendarAPI {
    constructor() {
        this.accessToken = null;
        this.isAuthenticated = false;
    }

    /**
     * Get OAuth token for Google Calendar API
     */
    async getAuthToken() {
        try {
            console.log('Attempting to get auth token...');
            
            // Check if chrome.identity is available
            if (!chrome.identity) {
                throw new Error('Chrome identity API not available. Make sure the extension has identity permission.');
            }
            
            const token = await chrome.identity.getAuthToken({ interactive: true });
            
            if (!token) {
                throw new Error('No token received from Google OAuth');
            }
            
            console.log('Auth token received successfully');
            this.accessToken = token;
            this.isAuthenticated = true;
            return token;
        } catch (error) {
            console.error('Failed to get auth token:', error);
            console.error('Error details:', {
                message: error.message,
                name: error.name,
                stack: error.stack
            });
            this.isAuthenticated = false;
            throw error;
        }
    }

    /**
     * Make authenticated request to Google Calendar API
     */
    async makeCalendarRequest(endpoint, params = {}) {
        if (!this.accessToken) {
            await this.getAuthToken();
        }

        const url = new URL(`https://www.googleapis.com/calendar/v3${endpoint}`);
        Object.keys(params).forEach(key => {
            if (params[key] !== undefined && params[key] !== null) {
                url.searchParams.append(key, params[key]);
            }
        });

        try {
            const response = await fetch(url.toString(), {
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    // Token expired, get a new one
                    this.accessToken = null;
                    await this.getAuthToken();
                    return this.makeCalendarRequest(endpoint, params);
                }
                throw new Error(`API request failed: ${response.status} ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('Calendar API request failed:', error);
            throw error;
        }
    }

    /**
     * Get list of user's calendars
     */
    async getCalendars() {
        try {
            const data = await this.makeCalendarRequest('/users/me/calendarList');
            return data.items || [];
        } catch (error) {
            console.error('Failed to fetch calendars:', error);
            return [];
        }
    }

    /**
     * Get calendar events for a specific time range
     */
    async getEvents(calendarId = 'primary', timeMin = null, timeMax = null, maxResults = 50) {
        try {
            const now = new Date();
            const params = {
                timeMin: timeMin || now.toISOString(),
                timeMax: timeMax || new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(), // Next 7 days
                maxResults,
                singleEvents: true,
                orderBy: 'startTime'
            };

            const data = await this.makeCalendarRequest(`/calendars/${calendarId}/events`, params);
            return data.items || [];
        } catch (error) {
            console.error('Failed to fetch events:', error);
            return [];
        }
    }

    /**
     * Get Google Tasks (if available)
     */
    async getTasks() {
        try {
            // Note: Google Tasks API requires different scopes and setup
            // For now, we'll focus on calendar events
            console.log('Google Tasks API integration would go here');
            return [];
        } catch (error) {
            console.error('Failed to fetch tasks:', error);
            return [];
        }
    }

    /**
     * Convert Google Calendar event to our task format
     */
    convertEventToTask(event) {
        const startTime = event.start?.dateTime || event.start?.date;
        const endTime = event.end?.dateTime || event.end?.date;
        
        return {
            id: `calendar_${event.id}`,
            title: event.summary || 'Untitled Event',
            completed: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            category: 'Calendar',
            dueAt: startTime,
            url: event.htmlLink,
            source: 'google_calendar',
            description: event.description || '',
            location: event.location || '',
            attendees: event.attendees?.length || 0,
            allDay: !event.start?.dateTime,
            endTime: endTime
        };
    }

    /**
     * Sync calendar events and convert to tasks
     */
    async syncCalendarEvents() {
        try {
            const calendars = await this.getCalendars();
            const allEvents = [];

            // Get events from primary calendar and any selected calendars
            for (const calendar of calendars) {
                if (calendar.primary || calendar.selected) {
                    const events = await this.getEvents(calendar.id);
                    allEvents.push(...events);
                }
            }

            // Convert events to task format
            const calendarTasks = allEvents.map(event => this.convertEventToTask(event));

            // Store calendar data
            await chrome.storage.local.set({
                [CALENDAR_STORAGE_KEY]: {
                    events: calendarTasks,
                    lastSync: new Date().toISOString(),
                    calendarCount: calendars.length
                }
            });

            return calendarTasks;
        } catch (error) {
            console.error('Failed to sync calendar events:', error);
            return [];
        }
    }

    /**
     * Get stored calendar data
     */
    async getStoredCalendarData() {
        try {
            const { [CALENDAR_STORAGE_KEY]: data } = await chrome.storage.local.get(CALENDAR_STORAGE_KEY);
            return data || { events: [], lastSync: null, calendarCount: 0 };
        } catch (error) {
            console.error('Failed to get stored calendar data:', error);
            return { events: [], lastSync: null, calendarCount: 0 };
        }
    }

    /**
     * Check if user is authenticated
     */
    async checkAuthentication() {
        try {
            await this.getAuthToken();
            return this.isAuthenticated;
        } catch (error) {
            return false;
        }
    }

    /**
     * Diagnostic function to check setup
     */
    async diagnoseSetup() {
        const diagnostics = {
            chromeIdentity: !!chrome.identity,
            manifest: null,
            permissions: null,
            clientId: null
        };

        try {
            // Check manifest
            const manifest = chrome.runtime.getManifest();
            diagnostics.manifest = manifest;
            diagnostics.clientId = manifest.oauth2?.client_id;
            diagnostics.permissions = manifest.permissions;
        } catch (error) {
            console.error('Error getting manifest:', error);
        }

        console.log('Calendar API Diagnostics:', diagnostics);
        return diagnostics;
    }

    /**
     * Sign out and clear stored data
     */
    async signOut() {
        try {
            if (this.accessToken) {
                await chrome.identity.removeCachedAuthToken({ token: this.accessToken });
            }
            this.accessToken = null;
            this.isAuthenticated = false;
            
            // Clear stored calendar data
            await chrome.storage.local.remove(CALENDAR_STORAGE_KEY);
        } catch (error) {
            console.error('Failed to sign out:', error);
        }
    }

    /**
     * Get sync settings
     */
    async getSyncSettings() {
        try {
            const { [CALENDAR_SYNC_KEY]: settings } = await chrome.storage.local.get(CALENDAR_SYNC_KEY);
            return settings || {
                enabled: false,
                syncInterval: 30, // minutes
                includeAllDay: true,
                includePastEvents: false,
                selectedCalendars: ['primary']
            };
        } catch (error) {
            console.error('Failed to get sync settings:', error);
            return {
                enabled: false,
                syncInterval: 30,
                includeAllDay: true,
                includePastEvents: false,
                selectedCalendars: ['primary']
            };
        }
    }

    /**
     * Save sync settings
     */
    async saveSyncSettings(settings) {
        try {
            await chrome.storage.local.set({ [CALENDAR_SYNC_KEY]: settings });
        } catch (error) {
            console.error('Failed to save sync settings:', error);
        }
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CalendarAPI;
} else {
    window.CalendarAPI = CalendarAPI;
}
