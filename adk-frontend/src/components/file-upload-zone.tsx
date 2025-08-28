'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
  Upload, 
  FileText, 
  FileSpreadsheet, 
  Image, 
  Download,
  Loader2,
  CheckCircle,
  AlertCircle,
  X,
  Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface FileUploadZoneProps {
  className?: string;
  onProcessComplete?: (outputFile: string) => void;
}

type ProcessingStatus = 'idle' | 'uploading' | 'processing' | 'completed' | 'error';

interface UploadedFile {
  file: File;
  preview?: string;
  status: ProcessingStatus;
  sessionId?: string;
  outputUrl?: string;
  error?: string;
}

export default function FileUploadZone({ className, onProcessComplete }: FileUploadZoneProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [userIntent, setUserIntent] = useState('Find and add email addresses and phone numbers for each contact');
  const [processing, setProcessing] = useState(false);

  // Handle file drop
  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles = acceptedFiles.map(file => ({
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
      status: 'idle' as ProcessingStatus
    }));
    setFiles(prev => [...prev, ...newFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png']
    },
    multiple: true
  });

  // Process a single file
  const processFile = async (index: number) => {
    const fileItem = files[index];
    if (!fileItem) return;

    // Update status to uploading
    setFiles(prev => prev.map((f, i) => 
      i === index ? { ...f, status: 'uploading' as ProcessingStatus } : f
    ));

    try {
      // Create form data
      const formData = new FormData();
      formData.append('file', fileItem.file);
      formData.append('user_intent', userIntent);

      // Upload and start processing
      const response = await fetch('http://localhost:8000/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) throw new Error('Upload failed');

      const data = await response.json();
      const sessionId = data.session_id;

      // Update status to processing
      setFiles(prev => prev.map((f, i) => 
        i === index ? { ...f, status: 'processing' as ProcessingStatus, sessionId } : f
      ));

      // Poll for completion
      let attempts = 0;
      const maxAttempts = 60; // 5 minutes with 5 second intervals
      
      const checkStatus = async () => {
        if (attempts >= maxAttempts) {
          throw new Error('Processing timeout');
        }
        
        const statusResponse = await fetch(`http://localhost:8000/api/job/${sessionId}/status`);
        const statusData = await statusResponse.json();

        if (statusData.status === 'completed') {
          // Update to completed
          setFiles(prev => prev.map((f, i) => 
            i === index ? { 
              ...f, 
              status: 'completed' as ProcessingStatus, 
              outputUrl: statusData.download_url 
            } : f
          ));
          
          if (onProcessComplete) {
            onProcessComplete(statusData.output_files[0]);
          }
        } else {
          // Continue polling
          attempts++;
          setTimeout(checkStatus, 5000); // Check every 5 seconds
        }
      };

      // Start polling
      setTimeout(checkStatus, 3000); // First check after 3 seconds

    } catch (error) {
      console.error('Processing error:', error);
      setFiles(prev => prev.map((f, i) => 
        i === index ? { 
          ...f, 
          status: 'error' as ProcessingStatus, 
          error: error instanceof Error ? error.message : 'Processing failed' 
        } : f
      ));
    }
  };

  // Process all files
  const processAllFiles = async () => {
    setProcessing(true);
    
    // Process files sequentially
    for (let i = 0; i < files.length; i++) {
      if (files[i].status === 'idle') {
        await processFile(i);
      }
    }
    
    setProcessing(false);
  };

  // Remove file
  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  // Download result
  const downloadResult = async (url: string, filename: string) => {
    const response = await fetch(`http://localhost:8000${url}`);
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(downloadUrl);
  };

  // Get file icon
  const getFileIcon = (file: File) => {
    if (file.type.startsWith('image/')) return <Image size={20} />;
    if (file.type.includes('sheet') || file.type.includes('csv')) return <FileSpreadsheet size={20} />;
    return <FileText size={20} />;
  };

  // Get status icon
  const getStatusIcon = (status: ProcessingStatus) => {
    switch (status) {
      case 'uploading':
        return <Loader2 size={16} className="animate-spin text-blue-500" />;
      case 'processing':
        return <Sparkles size={16} className="animate-pulse text-purple-500" />;
      case 'completed':
        return <CheckCircle size={16} className="text-green-500" />;
      case 'error':
        return <AlertCircle size={16} className="text-red-500" />;
      default:
        return null;
    }
  };

  return (
    <Card className={cn("w-full", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload size={24} />
          Multi-Agent File Processing
        </CardTitle>
        <CardDescription>
          Upload CSV, Excel, or images to enrich data with AI agents
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* User Intent Input */}
        <div className="space-y-2">
          <label className="text-sm font-medium">
            What would you like me to do with this data?
          </label>
          <Textarea
            value={userIntent}
            onChange={(e) => setUserIntent(e.target.value)}
            placeholder="E.g., Find email addresses and phone numbers for each contact"
            className="min-h-[80px]"
          />
        </div>

        {/* Drop Zone */}
        <div
          {...getRootProps()}
          className={cn(
            "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
            isDragActive ? "border-blue-500 bg-blue-50" : "border-gray-300 hover:border-gray-400"
          )}
        >
          <input {...getInputProps()} />
          <Upload size={48} className="mx-auto mb-4 text-gray-400" />
          {isDragActive ? (
            <p className="text-blue-600 font-medium">Drop the files here...</p>
          ) : (
            <div>
              <p className="text-gray-600 font-medium mb-1">
                Drag & drop files here, or click to select
              </p>
              <p className="text-sm text-gray-400">
                Supports CSV, Excel (.xlsx), and images (JPG, PNG)
              </p>
            </div>
          )}
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Files to Process</h3>
            {files.map((fileItem, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center gap-3 flex-1">
                  {getFileIcon(fileItem.file)}
                  <div className="flex-1">
                    <p className="text-sm font-medium">{fileItem.file.name}</p>
                    <p className="text-xs text-gray-500">
                      {(fileItem.file.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  {getStatusIcon(fileItem.status)}
                  {fileItem.status === 'processing' && (
                    <span className="text-xs text-purple-600">Processing records...</span>
                  )}
                  {fileItem.status === 'completed' && fileItem.outputUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadResult(fileItem.outputUrl!, `enriched_${fileItem.file.name}`)}
                      className="ml-2"
                    >
                      <Download size={14} className="mr-1" />
                      Download
                    </Button>
                  )}
                </div>
                {fileItem.status === 'idle' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeFile(index)}
                  >
                    <X size={16} />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Process Button */}
        {files.some(f => f.status === 'idle') && (
          <Button
            onClick={processAllFiles}
            disabled={processing || !userIntent.trim()}
            className="w-full"
          >
            {processing ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" />
                Processing Files...
              </>
            ) : (
              <>
                <Sparkles size={16} className="mr-2" />
                Process Files with AI
              </>
            )}
          </Button>
        )}

        {/* Info Alert */}
        <Alert>
          <AlertDescription className="text-sm">
            <strong>How it works:</strong>
            <ol className="mt-2 space-y-1 text-xs">
              <li>1. Upload files (CSV, Excel, or images)</li>
              <li>2. Coordinator agent analyzes your request and chooses the right specialist</li>
              <li>3. Data specialist processes CSV/Excel files, Image specialist handles images</li>
              <li>4. Download enriched results as new artifacts</li>
            </ol>
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}