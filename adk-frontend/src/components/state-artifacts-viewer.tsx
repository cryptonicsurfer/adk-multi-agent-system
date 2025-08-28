'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ChevronDown,
  ChevronRight,
  Database,
  FileText,
  Package,
  RefreshCw,
  Eye,
  EyeOff,
  Copy,
  Check
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface StateData {
  [key: string]: any;
}

interface Artifact {
  key: string;
  mime_type: string;
  size?: number;
  timestamp?: string;
  versions?: number;
}

interface StateArtifactsViewerProps {
  sessionId?: string;
  className?: string;
  defaultExpanded?: boolean;
  position?: 'left' | 'right' | 'bottom';
}

export default function StateArtifactsViewer({ 
  sessionId, 
  className,
  defaultExpanded = true,
  position = 'right'
}: StateArtifactsViewerProps) {
  const [state, setState] = useState<StateData>({});
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [expandedArtifacts, setExpandedArtifacts] = useState<Set<string>>(new Set());
  const [isVisible, setIsVisible] = useState(defaultExpanded);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  // Fetch state and artifacts
  const fetchData = async () => {
    if (!sessionId) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      // Fetch session state
      const stateResponse = await fetch(`http://localhost:8000/sessions/${sessionId}/state`);
      if (stateResponse.ok) {
        const stateData = await stateResponse.json();
        setState(stateData);
      }
      
      // Fetch artifacts
      const artifactsResponse = await fetch(`http://localhost:8000/sessions/${sessionId}/artifacts`);
      if (artifactsResponse.ok) {
        const artifactsData = await artifactsResponse.json();
        setArtifacts(artifactsData.artifacts || []);
      }
      
      setLastUpdate(new Date());
    } catch (err) {
      console.error('Failed to fetch state/artifacts:', err);
      setError('Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-refresh when session changes
  useEffect(() => {
    if (sessionId) {
      fetchData();
      // Set up polling for updates every 2 seconds
      const interval = setInterval(fetchData, 2000);
      return () => clearInterval(interval);
    }
  }, [sessionId]);

  // Toggle key expansion
  const toggleKey = (key: string) => {
    const newExpanded = new Set(expandedKeys);
    if (newExpanded.has(key)) {
      newExpanded.delete(key);
    } else {
      newExpanded.add(key);
    }
    setExpandedKeys(newExpanded);
  };

  // Toggle artifact expansion
  const toggleArtifact = (key: string) => {
    const newExpanded = new Set(expandedArtifacts);
    if (newExpanded.has(key)) {
      newExpanded.delete(key);
    } else {
      newExpanded.add(key);
    }
    setExpandedArtifacts(newExpanded);
  };

  // Copy to clipboard
  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  // Render value based on type
  const renderValue = (value: any, path: string = ''): JSX.Element => {
    if (value === null) return <span className="text-gray-400 italic">null</span>;
    if (value === undefined) return <span className="text-gray-400 italic">undefined</span>;
    
    if (typeof value === 'object' && !Array.isArray(value)) {
      const keys = Object.keys(value);
      if (keys.length === 0) return <span className="text-gray-400">{'{}'}</span>;
      
      return (
        <div className="ml-4 space-y-1">
          {keys.map(key => {
            const fullPath = path ? `${path}.${key}` : key;
            const isExpanded = expandedKeys.has(fullPath);
            const hasChildren = typeof value[key] === 'object' && value[key] !== null;
            
            return (
              <div key={key} className="text-sm">
                <div className="flex items-center gap-2 hover:bg-gray-50 rounded p-1">
                  {hasChildren && (
                    <button
                      onClick={() => toggleKey(fullPath)}
                      className="p-0.5 hover:bg-gray-200 rounded"
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                  )}
                  {!hasChildren && <span className="w-4" />}
                  
                  <span className="font-medium text-gray-700">{key}:</span>
                  
                  {!hasChildren && (
                    <span className={cn(
                      "text-gray-600",
                      typeof value[key] === 'string' && "text-green-600",
                      typeof value[key] === 'number' && "text-blue-600",
                      typeof value[key] === 'boolean' && "text-purple-600"
                    )}>
                      {typeof value[key] === 'string' ? `"${value[key]}"` : String(value[key])}
                    </span>
                  )}
                  
                  {Array.isArray(value[key]) && (
                    <Badge variant="outline" className="text-xs">
                      Array[{value[key].length}]
                    </Badge>
                  )}
                  
                  <button
                    onClick={() => copyToClipboard(JSON.stringify(value[key], null, 2), fullPath)}
                    className="ml-auto p-1 hover:bg-gray-200 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    {copiedKey === fullPath ? (
                      <Check size={12} className="text-green-500" />
                    ) : (
                      <Copy size={12} className="text-gray-400" />
                    )}
                  </button>
                </div>
                
                {hasChildren && isExpanded && renderValue(value[key], fullPath)}
              </div>
            );
          })}
        </div>
      );
    }
    
    if (Array.isArray(value)) {
      if (value.length === 0) return <span className="text-gray-400">[]</span>;
      
      return (
        <div className="ml-4 space-y-1">
          {value.map((item, index) => {
            const fullPath = `${path}[${index}]`;
            const isExpanded = expandedKeys.has(fullPath);
            const hasChildren = typeof item === 'object' && item !== null;
            
            return (
              <div key={index} className="text-sm">
                <div className="flex items-center gap-2 hover:bg-gray-50 rounded p-1">
                  {hasChildren && (
                    <button
                      onClick={() => toggleKey(fullPath)}
                      className="p-0.5 hover:bg-gray-200 rounded"
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                  )}
                  
                  <span className="text-gray-500">[{index}]</span>
                  
                  {!hasChildren && (
                    <span className={cn(
                      "text-gray-600",
                      typeof item === 'string' && "text-green-600",
                      typeof item === 'number' && "text-blue-600",
                      typeof item === 'boolean' && "text-purple-600"
                    )}>
                      {typeof item === 'string' ? `"${item}"` : String(item)}
                    </span>
                  )}
                </div>
                
                {hasChildren && isExpanded && renderValue(item, fullPath)}
              </div>
            );
          })}
        </div>
      );
    }
    
    return <span className="text-gray-600">{String(value)}</span>;
  };

  // Format file size
  const formatSize = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${sizes[i]}`;
  };

  // Get MIME type icon
  const getMimeIcon = (mimeType: string) => {
    if (mimeType.startsWith('text/')) return <FileText size={14} />;
    if (mimeType.startsWith('image/')) return '🖼️';
    if (mimeType.startsWith('video/')) return '🎥';
    if (mimeType.startsWith('audio/')) return '🎵';
    if (mimeType.includes('pdf')) return '📄';
    if (mimeType.includes('json')) return '{}';
    return <Package size={14} />;
  };

  if (!sessionId) {
    return (
      <Card className={cn("bg-gray-50", className)}>
        <CardContent className="p-4 text-center text-gray-500">
          <Database size={32} className="mx-auto mb-2 text-gray-400" />
          <p className="text-sm">No active session</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={cn(
      "flex flex-col bg-white border-l shadow-lg",
      position === 'right' && "h-screen max-h-screen",
      position === 'bottom' && "w-full",
      !isVisible && position === 'right' && "w-12",
      !isVisible && position === 'bottom' && "h-12",
      className
    )}>
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b bg-gray-50">
        <div className="flex items-center gap-2">
          <Database size={16} className="text-gray-600" />
          <h3 className="font-semibold text-sm">Session Data</h3>
          {lastUpdate && (
            <span className="text-xs text-gray-400">
              {lastUpdate.toLocaleTimeString()}
            </span>
          )}
        </div>
        
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={fetchData}
            disabled={isLoading}
            className="h-7 w-7 p-0"
          >
            <RefreshCw size={14} className={cn(isLoading && "animate-spin")} />
          </Button>
          
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsVisible(!isVisible)}
            className="h-7 w-7 p-0"
          >
            {isVisible ? <EyeOff size={14} /> : <Eye size={14} />}
          </Button>
        </div>
      </div>

      {isVisible && (
        <ScrollArea className="flex-1 min-h-0 max-h-full overflow-auto">
          <div className="p-3 space-y-4">
            {/* Session State */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-medium flex items-center gap-2">
                  <Database size={14} />
                  State
                  <Badge variant="secondary" className="text-xs">
                    {Object.keys(state).length} keys
                  </Badge>
                </h4>
              </div>
              
              <Card className="bg-gray-50 border-gray-200">
                <CardContent className="p-3 group">
                  {Object.keys(state).length === 0 ? (
                    <p className="text-xs text-gray-400 italic text-center py-2">Empty state</p>
                  ) : (
                    renderValue(state)
                  )}
                </CardContent>
              </Card>
            </div>

            <Separator />

            {/* Artifacts */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-medium flex items-center gap-2">
                  <Package size={14} />
                  Artifacts
                  <Badge variant="secondary" className="text-xs">
                    {artifacts.length}
                  </Badge>
                </h4>
              </div>
              
              {artifacts.length === 0 ? (
                <Card className="bg-gray-50 border-gray-200">
                  <CardContent className="p-3">
                    <p className="text-xs text-gray-400 italic text-center py-2">No artifacts</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-2">
                  {artifacts.map(artifact => {
                    const isExpanded = expandedArtifacts.has(artifact.key);
                    
                    return (
                      <Card key={artifact.key} className="bg-gray-50 border-gray-200">
                        <CardContent className="p-2">
                          <button
                            onClick={() => toggleArtifact(artifact.key)}
                            className="w-full flex items-center gap-2 hover:bg-gray-100 rounded p-1 text-left"
                          >
                            {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                            <span className="text-xs">{getMimeIcon(artifact.mime_type)}</span>
                            <span className="text-xs font-mono flex-1 truncate">{artifact.key}</span>
                            <Badge variant="outline" className="text-xs">
                              {formatSize(artifact.size)}
                            </Badge>
                          </button>
                          
                          {isExpanded && (
                            <div className="mt-2 p-2 bg-white rounded text-xs space-y-1">
                              <div className="flex justify-between">
                                <span className="text-gray-500">MIME:</span>
                                <span className="font-mono">{artifact.mime_type}</span>
                              </div>
                              {artifact.timestamp && (
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Modified:</span>
                                  <span>{new Date(artifact.timestamp).toLocaleString()}</span>
                                </div>
                              )}
                              {artifact.versions && artifact.versions > 1 && (
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Versions:</span>
                                  <Badge variant="secondary" className="text-xs">{artifact.versions}</Badge>
                                </div>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="w-full mt-2 h-7 text-xs"
                                onClick={() => window.open(`http://localhost:8000/artifacts/${sessionId}/${artifact.key}`, '_blank')}
                              >
                                Download
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {error && (
              <div className="p-2 bg-red-50 text-red-600 text-xs rounded">
                {error}
              </div>
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}