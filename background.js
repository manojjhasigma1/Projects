// background.js (MV3 service worker, module)
const storageKey = 'tasks_v1';
const MENU_ID = 'add_to_tasks';
const NOTIF_PREFIX = 'task_due_';

// Utilities
async function loadTasks() {
	const { [storageKey]: tasks } = await chrome.storage.sync.get(storageKey);
	return Array.isArray(tasks) ? tasks : [];
}

async function saveTasks(tasks) {
	try {
		await chrome.storage.sync.set({ [storageKey]: tasks });
		return true;
	} catch (err) {
		console.warn('Failed to save tasks to storage.sync:', err);
		try {
			await chrome.notifications.create({
				iconUrl: 'icons/icon128.png',
				type: 'basic',
				title: 'Tasks storage is full',
				message: 'Your tasks exceeded Chrome sync storage limits. Consider exporting and cleaning up completed tasks.'
			});
		} catch {}
		return false;
	}
}

function uid() {
	return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function getWhenFromISO(isoString) {
	if (!isoString) return null;
	const when = new Date(isoString).getTime();
	if (Number.isNaN(when)) return null;
	return when;
}

async function scheduleAlarmForTask(task) {
	if (!task?.dueAt || task.completed) return;
	const whenMs = getWhenFromISO(task.dueAt);
	if (!whenMs) return;
	const now = Date.now();
	// If due time already passed, schedule immediately in 0.1 minutes to trigger soon
	const delayMinutes = Math.max(0.1, (whenMs - now) / 60000);
	await chrome.alarms.create(`${NOTIF_PREFIX}${task.id}`, { delayInMinutes: delayMinutes });
}

async function clearAlarmForTask(taskId) {
	await chrome.alarms.clear(`${NOTIF_PREFIX}${taskId}`);
}

async function rescheduleAllAlarms() {
	const tasks = await loadTasks();
	// Clear all existing task alarms first
	const all = await chrome.alarms.getAll();
	await Promise.all(all.filter(a => a.name.startsWith(NOTIF_PREFIX)).map(a => chrome.alarms.clear(a.name)));
	await Promise.all(tasks.map(scheduleAlarmForTask));
}

async function updateBadge() {
	try {
		const tasks = await loadTasks();
		const incomplete = tasks.filter(t => !t.completed).length;
		await chrome.action.setBadgeBackgroundColor({ color: '#0ea5e9' });
		await chrome.action.setBadgeText({ text: incomplete ? String(incomplete) : '' });
	} catch (e) {
		// no-op
	}
}

// Context menu setup
chrome.runtime.onInstalled.addListener(async () => {
	try {
		await chrome.contextMenus.create({
			id: MENU_ID,
			title: 'Add to Tasks',
			contexts: ['selection']
		});
	} catch (e) {
		// Likely already created on update
	}
	await updateBadge();
	await rescheduleAllAlarms();
	
	// Set up calendar sync alarm
	await chrome.alarms.create(CALENDAR_SYNC_ALARM, { 
		delayInMinutes: 30, 
		periodInMinutes: 30 
	});
});

chrome.runtime.onStartup.addListener(async () => {
	await updateBadge();
	await rescheduleAllAlarms();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
	if (info.menuItemId !== MENU_ID) return;
	const selectedText = (info.selectionText || '').trim();
	if (!selectedText) return;
	const tasks = await loadTasks();
	const newTask = {
		id: uid(),
		title: selectedText.slice(0, 200),
		completed: false,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		category: undefined,
		dueAt: undefined,
		url: tab?.url
	};
	tasks.unshift(newTask);
	if (await saveTasks(tasks)) {
		await updateBadge();
	}
});

// Storage change reactions: update badge and alarms
chrome.storage.onChanged.addListener(async (changes, areaName) => {
	if (areaName !== 'sync' || !changes[storageKey]) return;
	await updateBadge();
	await rescheduleAllAlarms();
});


// Clicking notification: open task URL or popup
chrome.notifications.onClicked.addListener(async (notificationId) => {
	if (!notificationId.startsWith(NOTIF_PREFIX)) return;
	const taskId = notificationId.slice(NOTIF_PREFIX.length);
	const tasks = await loadTasks();
	const task = tasks.find(t => t.id === taskId);
	if (task?.url) {
		await chrome.tabs.create({ url: task.url });
	} else {
		// Focus current window and open the popup by simulating action click
		try {
			// There is no direct API to open the popup; open the options by creating a tab pointing to chrome-extension URL
			// Fallback: open a new tab to the URL if present; otherwise just focus the browser by creating a blank tab
			await chrome.tabs.create({ url: 'chrome://newtab' });
		} catch {}
	}
	try { await chrome.notifications.clear(notificationId); } catch {}
});

// Optional: clean up completed task alarms if completion toggled
async function cleanupCompletedTaskAlarms() {
	const tasks = await loadTasks();
	const completedIds = new Set(tasks.filter(t => t.completed).map(t => t.id));
	const all = await chrome.alarms.getAll();
	await Promise.all(all
		.filter(a => a.name.startsWith(NOTIF_PREFIX))
		.filter(a => completedIds.has(a.name.slice(NOTIF_PREFIX.length)))
		.map(a => chrome.alarms.clear(a.name))
	);
}

chrome.storage.onChanged.addListener(async (changes, areaName) => {
	if (areaName !== 'sync' || !changes[storageKey]) return;
	await cleanupCompletedTaskAlarms();
});

// Calendar sync functionality
const CALENDAR_SYNC_ALARM = 'calendar_sync_alarm';
const CALENDAR_STORAGE_KEY = 'calendar_data_v1';

// Import calendar API (we'll need to make it available in background)
async function syncCalendarInBackground() {
	try {
		// This would require importing the calendar API in background
		// For now, we'll set up the alarm structure
		console.log('Calendar sync would happen here in background');
	} catch (error) {
		console.error('Background calendar sync failed:', error);
	}
}


// Handle messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
	if (request.action === 'callOllama') {
		handleOllamaRequest(request.data)
			.then(result => sendResponse({ result }))
			.catch(error => sendResponse({ error: error.message }));
		return true; // Keep the message channel open for async response
	} else if (request.action === 'testOllama') {
		testOllamaConnection()
			.then(result => sendResponse({ result }))
			.catch(error => sendResponse({ error: error.message }));
		return true;
	}
});

// Test Ollama connection
async function testOllamaConnection() {
	const endpoints = [
		'http://localhost:11434/api/tags',
		'http://127.0.0.1:11434/api/tags'
	];
	
	for (const endpoint of endpoints) {
		try {
			console.log(`Testing connection to ${endpoint}`);
			const response = await fetch(endpoint, {
				method: 'GET',
				headers: {
					'Content-Type': 'application/json',
					'Accept': 'application/json',
					'User-Agent': 'Chrome-Extension'
				},
				mode: 'cors'
			});
			
			console.log(`Test response status: ${response.status} ${response.statusText}`);
			
			if (response.ok) {
				const result = await response.json();
				console.log('Ollama connection test successful:', result);
				return { success: true, endpoint, models: result.models || [] };
			} else {
				const errorText = await response.text();
				console.error(`Test failed with status ${response.status}:`, errorText);
			}
		} catch (error) {
			console.warn(`Connection test failed for ${endpoint}:`, error.message);
		}
	}
	
	throw new Error('Cannot connect to Ollama server');
}

// Ollama API handler
async function handleOllamaRequest(data) {
	const { model, prompt, stream } = data;
	
	console.log('Ollama request received:', { model, promptLength: prompt.length });
	
	// Try multiple endpoints in case of CORS issues
	const endpoints = [
		'http://localhost:11434/api/generate',
		'http://127.0.0.1:11434/api/generate'
	];
	
	for (const endpoint of endpoints) {
		try {
			console.log(`Attempting to connect to ${endpoint}`);
			
			const response = await fetch(endpoint, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Accept': 'application/json',
					'User-Agent': 'Chrome-Extension'
				},
				mode: 'cors',
				body: JSON.stringify({
					model: model,
					prompt: prompt,
					stream: stream || false
				})
			});

			console.log(`Response status: ${response.status} ${response.statusText}`);

			if (!response.ok) {
				const errorText = await response.text();
				console.error(`HTTP Error ${response.status}:`, errorText);
				throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
			}

			const result = await response.json();
			console.log('Ollama response received:', result);
			return result.response || 'No response received from Ollama.';
		} catch (error) {
			console.warn(`Failed to connect to ${endpoint}:`, error.message);
			// Continue to next endpoint
		}
	}
	
	throw new Error('Unable to connect to Ollama server. Please ensure Ollama is running at http://localhost:11434');
}

// Handle calendar sync alarm
chrome.alarms.onAlarm.addListener(async (alarm) => {
	if (alarm.name === CALENDAR_SYNC_ALARM) {
		await syncCalendarInBackground();
		return;
	}
	
	// Existing alarm handling for task notifications
	if (!alarm.name.startsWith(NOTIF_PREFIX)) return;
	const taskId = alarm.name.slice(NOTIF_PREFIX.length);
	const tasks = await loadTasks();
	const task = tasks.find(t => t.id === taskId);
	if (!task || task.completed) return;
	try {
		await chrome.notifications.create(alarm.name, {
			iconUrl: 'icons/icon128.png',
			type: 'basic',
			title: 'Task due',
			message: task.title,
			contextMessage: task.category ? `#${task.category}` : undefined,
			priority: 2
		});
	} catch (e) {}
});