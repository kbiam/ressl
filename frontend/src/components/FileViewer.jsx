import './FileViewer.css';

function FileViewer({ file, content, isLoading }) {
  if (!file) {
    return (
      <div className="file-viewer empty">
        <div className="empty-state">
          <p>📄 Select a file to view its contents</p>
        </div>
      </div>
    );
  }

  return (
    <div className="file-viewer">
      <div className="file-viewer-header">
        <span className="file-name">{file.name}</span>
        <span className="file-path">{file.path}</span>
      </div>

      <div className="file-viewer-content">
        {isLoading ? (
          <div className="loading">Loading...</div>
        ) : (
          <pre>
            <code>{content}</code>
          </pre>
        )}
      </div>
    </div>
  );
}

export default FileViewer;