import { useState, useRef, useEffect } from 'react';
import './App.css';
import { uploadFolder, sendPrompt, listFiles, readFile, cleanupSession } from './api';
import FileExplorer from './components/FileExplorer';
import ChatInterface from './components/ChatInterface';
import FileViewer from './components/FileViewer';

function App() {
  const [sessionId, setSessionId] = useState(null);
  const [files, setFiles] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');

  // Handle folder upload
  const handleFolderUpload = async (event) => {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;

    setIsLoading(true);
    setUploadProgress('Uploading files...');

    try {
      const result = await uploadFolder(files);
      setSessionId(result.sessionId);
      setUploadProgress(`✓ Uploaded ${files.length} files`);
      
      // Load file list
      await loadFiles(result.sessionId);
      
      setMessages([
        {
          role: 'assistant',
          content: `Workspace initialized with ${files.length} files. How can I help you edit them?`,
        },
      ]);
    } catch (error) {
      console.error('Upload error:', error);
      setUploadProgress(`✗ Upload failed: ${error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Load file list
  const loadFiles = async (sid) => {
    try {
      const fileData = await listFiles(sid || sessionId);
      setFiles(fileData.files || []);
    } catch (error) {
      console.error('Error loading files:', error);
    }
  };

  // Handle file selection
  const handleFileSelect = async (file) => {
    if (file.type === 'directory') return;

    setSelectedFile(file);
    setIsLoading(true);

    try {
      const result = await readFile(sessionId, file.path);
      setFileContent(result.content);
    } catch (error) {
      console.error('Error reading file:', error);
      setFileContent(`Error: ${error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle sending prompt
  const handleSendPrompt = async (prompt) => {
    if (!sessionId || !prompt.trim()) return;

    // Add user message
    setMessages((prev) => [...prev, { role: 'user', content: prompt }]);
    setIsLoading(true);

    try {
      const result = await sendPrompt(sessionId, prompt);

      // Add assistant response
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: result.response },
      ]);

      // Reload files to show changes
      await loadFiles(sessionId);

      // If a file was being viewed, reload it
      if (selectedFile) {
        const result = await readFile(sessionId, selectedFile.path);
        setFileContent(result.content);
      }
    } catch (error) {
      console.error('Error sending prompt:', error);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${error.message}` },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (sessionId) {
        cleanupSession(sessionId);
      }
    };
  }, [sessionId]);

  return (
    <div className="app">
      <header className="app-header">
        <h1>🤖 MCP File Editor</h1>
        <p>AI-powered file operations with Model Context Protocol</p>
      </header>

      <div className="app-container">
        {!sessionId ? (
          <div className="upload-section">
            <div className="upload-card">
              <h2>Upload Your Project Folder</h2>
              <p>Select a folder to start editing files with AI</p>
              
              <label htmlFor="folder-upload" className="upload-button">
                📁 Choose Folder
              </label>
              <input
                id="folder-upload"
                type="file"
                webkitdirectory=""
                directory=""
                multiple
                onChange={handleFolderUpload}
                style={{ display: 'none' }}
              />

              {uploadProgress && (
                <div className="upload-progress">{uploadProgress}</div>
              )}
            </div>
          </div>
        ) : (
          <div className="workspace">
            <div className="sidebar">
              <div className="sidebar-header">
                <h3>📂 Files</h3>
                <button
                  className="refresh-button"
                  onClick={() => loadFiles(sessionId)}
                  title="Refresh"
                >
                  ⟳
                </button>
              </div>
              <FileExplorer
                files={files}
                onFileSelect={handleFileSelect}
                selectedFile={selectedFile}
              />
            </div>

            <div className="main-content">
              <div className="file-viewer-section">
                <FileViewer
                  file={selectedFile}
                  content={fileContent}
                  isLoading={isLoading}
                />
              </div>

              <div className="chat-section">
                <ChatInterface
                  messages={messages}
                  onSendMessage={handleSendPrompt}
                  isLoading={isLoading}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;