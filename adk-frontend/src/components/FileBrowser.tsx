import React, { useState, useEffect, useCallback } from 'react';
import { FolderIcon, DocumentIcon, PhotoIcon, TableCellsIcon, CloudArrowDownIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { Badge } from '@/components/ui/badge';

interface FileItem {
  name: string;
  path?: string;
  size?: number;
  type: string;
  timestamp?: string; // For 'new' badge logic
}

interface Artifact {
  key: string;
  mime_type: string;
  size?: number;
  timestamp?: string;
}

interface FileBrowserProps {
  sessionId: string;
  onFileSelect?: (file: FileItem) => void;
}

const FileBrowser: React.FC<FileBrowserProps> = ({ sessionId, onFileSelect }) => {
  const [files, setFiles] = useState<{
    workspace_files: FileItem[];
    temp_artifacts_files: FileItem[];
    artifacts: FileItem[];
  }>({
    workspace_files: [],
    temp_artifacts_files: [],
    artifacts: []
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = useCallback(async () => {
    if (!sessionId) {
      setFiles({ workspace_files: [], temp_artifacts_files: [], artifacts: [] });
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      // Fetch local files and session artifacts concurrently
      const [localFilesResponse, artifactsResponse] = await Promise.all([
        fetch(`http://localhost:8000/api/files/${sessionId}`),
        fetch(`http://localhost:8000/sessions/${sessionId}/artifacts`)
      ]);

      // Process local files response
      const localFilesData = localFilesResponse.ok
        ? await localFilesResponse.json()
        : { workspace_files: [], temp_artifacts_files: [] };

      if (!localFilesResponse.ok) {
          console.error(`API Error fetching local files (${localFilesResponse.status}):`, await localFilesResponse.text());
      }

      // Process artifacts response
      const artifactsData = artifactsResponse.ok
        ? await artifactsResponse.json()
        : { artifacts: [] };

      if (!artifactsResponse.ok) {
          console.error(`API Error fetching artifacts (${artifactsResponse.status}):`, await artifactsResponse.text());
      }

      // Transform artifacts to match the FileItem interface
      const transformedArtifacts = (artifactsData.artifacts || []).map((art: Artifact) => ({
        name: art.key,
        size: art.size,
        type: 'artifact',
        timestamp: art.timestamp,
      }));

      setFiles({
        workspace_files: localFilesData.workspace_files || [],
        temp_artifacts_files: localFilesData.temp_artifacts_files || [],
        artifacts: transformedArtifacts,
      });

    } catch (err) {
      setError('Failed to load files from one or more sources.');
      console.error('Error fetching files:', err);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (sessionId) {
      fetchFiles();
      // Refresh every 5 seconds
      const interval = setInterval(fetchFiles, 5000);
      return () => clearInterval(interval);
    }
  }, [sessionId, fetchFiles]);

  const getFileIcon = (type: string) => {
    if (type === 'csv' || type === 'xlsx') {
      return <TableCellsIcon className="h-5 w-5 text-green-500" />;
    } else if (type === 'png' || type === 'jpg' || type === 'jpeg') {
      return <PhotoIcon className="h-5 w-5 text-blue-500" />;
    } else if (type === 'artifact') {
      return <CloudArrowDownIcon className="h-5 w-5 text-purple-500" />;
    } else {
      return <DocumentIcon className="h-5 w-5 text-gray-500" />;
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const FileList = ({ title, files, icon }: { title: string; files: FileItem[]; icon: React.ReactNode }) => (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-2 text-sm font-medium text-gray-700">
        {icon}
        <span>{title}</span>
        <span className="text-gray-400">({files.length})</span>
      </div>
      {files.length === 0 ? (
        <div className="text-sm text-gray-400 ml-7">No files</div>
      ) : (
        <div className="space-y-1">
          {files.map((file, idx) => {
            const isNew = file.type === 'artifact' && file.timestamp && (new Date().getTime() - new Date(file.timestamp).getTime()) < 10000;
            return (
              <div
                key={idx}
                className="flex items-center gap-2 px-2 py-1 hover:bg-gray-50 rounded cursor-pointer group"
                onClick={() => {
                  if (file.type === 'artifact') {
                    window.open(`http://localhost:8000/artifacts/${sessionId}/${file.name}`, '_blank');
                  } else {
                    onFileSelect?.(file);
                  }
                }}
              >
                {getFileIcon(file.type)}
                <span className="text-sm text-gray-700 flex-1 truncate">{file.name}</span>
                {isNew && (
                  <Badge variant="default" className="bg-blue-500 hover:bg-blue-600 text-white animate-pulse">
                    NEW
                  </Badge>
                )}
                {file.size && (
                  <span className="text-xs text-gray-400">{formatFileSize(file.size)}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-medium text-gray-900">Files</h3>
        <button
          onClick={fetchFiles}
          className="p-1 hover:bg-gray-100 rounded"
          disabled={loading}
        >
          <ArrowPathIcon className={`h-4 w-4 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded p-2 mb-4 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <FileList
          title="Workspace Files"
          files={files.workspace_files}
          icon={<FolderIcon className="h-5 w-5 text-gray-500" />}
        />

        <FileList
          title="Temporary Files (from uploads)"
          files={files.temp_artifacts_files}
          icon={<FolderIcon className="h-5 w-5 text-orange-500" />}
        />

        <FileList
          title="Processed Artifacts"
          files={files.artifacts}
          icon={<CloudArrowDownIcon className="h-5 w-5 text-purple-500" />}
        />
      </div>

      <div className="mt-4 pt-4 border-t border-gray-200">
        <div className="text-xs text-gray-400">
          <div>📁 Workspace: /workspace</div>
          <div>📦 Temp: /temp_artifacts</div>
          <div>☁️ Artifacts: From session</div>
        </div>
      </div>
    </div>
  );
};

export default FileBrowser;