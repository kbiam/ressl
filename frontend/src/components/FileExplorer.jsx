import { useState } from 'react';
import './FileExplorer.css';

function FileExplorer({ files, onFileSelect, selectedFile }) {
  const [expandedDirs, setExpandedDirs] = useState(new Set());

  
  const buildFileTree = (files) => {
    const tree = {};

    files.forEach((file) => {
      const parts = file.path.split('/');
      let current = tree;

      parts.forEach((part, index) => {
        if (!current[part]) {
          current[part] = {
            name: part,
            path: parts.slice(0, index + 1).join('/'),
            type: index === parts.length - 1 ? file.type : 'directory',
            size: file.size,
            children: {},
            file: index === parts.length - 1 ? file : null,
          };
        }
        current = current[part].children;
      });
    });

    return tree;
  };

  const toggleDirectory = (path) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const renderTree = (node, depth = 0) => {
    const entries = Object.values(node);
    
    return entries.map((entry) => {
      const isExpanded = expandedDirs.has(entry.path);
      const isSelected = selectedFile?.path === entry.path;
      const hasChildren = Object.keys(entry.children).length > 0;

      return (
        <div key={entry.path} className="tree-item">
          <div
            className={`tree-node ${isSelected ? 'selected' : ''}`}
            style={{ paddingLeft: `${depth * 20}px` }}
            onClick={() => {
              if (entry.type === 'directory') {
                toggleDirectory(entry.path);
              } else {
                onFileSelect(entry.file);
              }
            }}
          >
            <span className="tree-icon">
              {entry.type === 'directory' ? (
                isExpanded ? '📂' : '📁'
              ) : (
                getFileIcon(entry.name)
              )}
            </span>
            <span className="tree-label">{entry.name}</span>
            {entry.type === 'file' && (
              <span className="tree-size">{formatSize(entry.size)}</span>
            )}
          </div>

          {entry.type === 'directory' && isExpanded && hasChildren && (
            <div className="tree-children">
              {renderTree(entry.children, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  const getFileIcon = (filename) => {
    const ext = filename.split('.').pop().toLowerCase();
    const iconMap = {
      js: '📜',
      jsx: '⚛️',
      ts: '📘',
      tsx: '⚛️',
      py: '🐍',
      json: '📋',
      html: '🌐',
      css: '🎨',
      md: '📝',
      txt: '📄',
      png: '🖼️',
      jpg: '🖼️',
      svg: '🎭',
    };
    return iconMap[ext] || '📄';
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  const fileTree = buildFileTree(files);

  return (
    <div className="file-explorer">
      {files.length === 0 ? (
        <div className="empty-state">No files</div>
      ) : (
        renderTree(fileTree)
      )}
    </div>
  );
}

export default FileExplorer;