const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export async function uploadFolder(files) {
  const formData = new FormData();
  
  // Generate session ID
  const sessionId = Date.now().toString();
  formData.append('sessionId', sessionId);

  // Add all files with their relative paths
  files.forEach((file) => {
    formData.append('files', file, file.webkitRelativePath || file.name);
  });

  const response = await fetch(`${API_URL}/api/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Upload failed');
  }

  return response.json();
}

export async function sendPrompt(sessionId, prompt) {
  const response = await fetch(`${API_URL}/api/prompt`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sessionId, prompt }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to process prompt');
  }

  return response.json();
}

export async function listFiles(sessionId) {
  const response = await fetch(`${API_URL}/api/files/${sessionId}`);

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to list files');
  }

  return response.json();
}

export async function readFile(sessionId, filepath) {
  const response = await fetch(`${API_URL}/api/file/${sessionId}/${filepath}`);

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to read file');
  }

  return response.json();
}

export async function cleanupSession(sessionId) {
  try {
    await fetch(`${API_URL}/api/session/${sessionId}`, {
      method: 'DELETE',
    });
  } catch (error) {
    console.error('Cleanup error:', error);
  }
}