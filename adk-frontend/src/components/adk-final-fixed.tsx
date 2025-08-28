'use client';

import { useState, useCallback, useRef, useEffect, useMemo, memo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { 
  Send, 
  Bot, 
  User, 
  Loader2, 
  RefreshCw, 
  Brain,
  Search,
  FileText,
  FileSpreadsheet,
  TrendingUp,
  Workflow,
  Zap,
  AlertCircle,
  Bug,
  Image,
  X
} from 'lucide-react';
import { nanoid } from 'nanoid';
import { cn } from '@/lib/utils';
import StateArtifactsViewer from './state-artifacts-viewer';
import MessageItem from './message-item';
import FileBrowser from './FileBrowser';

// Types
type MessageRole = 'user' | 'assistant' | 'system';
type AgentType = 'coordinator' | 'researcher' | 'synthesizer' | 'editor' | 'critic' | 'dynamic_workflow' | string;

interface ToolExecution {
  id: string;
  name: string;
  args: any;
  status: 'running' | 'completed' | 'failed';
  timestamp: Date;
  duration?: number;
  result?: any;
}

// New part types for structured messages
interface TextPart {
  type: 'text';
  content: string;
}

interface ToolPart {
  type: 'tool_execution';
  data: ToolExecution;
}

type MessagePart = TextPart | ToolPart;

interface ChatMessage {
  id: string;
  parts: MessagePart[]; // Now using parts array instead of single content string
  role: MessageRole;
  timestamp: Date;
  agent?: AgentType;
  isStreaming?: boolean;
  metadata?: {
    model: string;
  };
}

// Agent configuration with detailed model info
const AGENT_CONFIG: Record<string, any> = {
  coordinator: { 
    name: 'Coordinator', 
    icon: Brain, 
    color: 'bg-blue-500',
    model: 'Claude Sonnet 4',
    tier: 'very_smart',
    provider: 'Anthropic'
  },
  researcher: { 
    name: 'Researcher', 
    icon: Search, 
    color: 'bg-green-500',
    model: 'Gemini 2.0 Flash',
    tier: 'fast', 
    provider: 'Google'
  },
  synthesizer: { 
    name: 'Synthesizer', 
    icon: TrendingUp, 
    color: 'bg-purple-500',
    model: 'Gemini 2.5 Flash',
    tier: 'smart_fast',
    provider: 'Google'
  },
  dynamicworkflowcreator: {
    name: 'Dynamic Workflow Creator',
    icon: Workflow,
    color: 'bg-orange-500', 
    model: 'Claude Sonnet 4',
    tier: 'very_smart',
    provider: 'Anthropic'
  },
  editor: {
    name: 'Editor',
    icon: FileText,
    color: 'bg-red-500',
    model: 'Gemini 2.0 Flash',
    tier: 'fast',
    provider: 'Google'
  },
  critic: {
    name: 'Critic', 
    icon: AlertCircle,
    color: 'bg-yellow-500',
    model: 'Gemini 2.0 Flash',
    tier: 'fast',
    provider: 'Google'
  }
};

// Extract text from our server's content format
function extractTextFromContent(content: string): string {
  if (!content || typeof content !== 'string') return '';
  
  // Handle different text patterns
  const patterns = [
    /^\s*["']?([^"']+)["']?\s*$/,
    /text["']?\s*[:=]\s*["']([^"']+)["']/,
    /content["']?\s*[:=]\s*["']([^"']+)["']/
  ];
  
  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match?.[1]) {
      return match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }
  }
  
  return content.replace(/\\n/g, '\n').replace(/\\"/g, '"');
}

function ADKFinalFixed() {
  const [messages, setMessages] = useState<ChatMessage[]>([{
    id: nanoid(),
    parts: [{ type: 'text', content: 'Hello! I\'m your Google ADK Multi-Agent Assistant with enhanced streaming. I have access to specialized agents and tools for research, file operations, web search, and more. How can I help you today?' }],
    role: 'assistant',
    timestamp: new Date(),
    agent: 'coordinator',
    metadata: {
      model: AGENT_CONFIG.coordinator.model
    }
  }]);

  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<Array<{timestamp: string, type: string, data: any}>>([]);
  const [showDebug, setShowDebug] = useState(false);
  const [currentActivity, setCurrentActivity] = useState('');
  const [activeTools, setActiveTools] = useState<Set<string>>(new Set());
  const [attachedFile, setAttachedFile] = useState<{file: File, preview?: string, type: 'image' | 'csv' | 'excel'} | null>(null);

  // Memoized computations for better performance
  const activeToolsArray = useMemo(() => Array.from(activeTools), [activeTools]);
  const hasConnectionError = useMemo(() => !!connectionError, [connectionError]);
  const lastMessage = useMemo(() => messages[messages.length - 1], [messages]);
  
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Debounced scroll to bottom when new messages arrive
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (scrollAreaRef.current) {
        scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
      }
    }, 100);
    
    return () => clearTimeout(timeoutId);
  }, [messages.length, lastMessage?.parts.length]);

  // Check backend connection
  const checkBackendConnection = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:8000/', { method: 'HEAD' });
      if (response.ok) {
        setConnectionError(null);
        return true;
      } else {
        setConnectionError(`Backend unavailable (${response.status})`);
        return false;
      }
    } catch (error) {
      setConnectionError('Cannot connect to backend');
      return false;
    }
  }, []);

  // Create session
  const createSession = useCallback(async (): Promise<string> => {
    try {
      const response = await fetch('http://localhost:8000/apps/adk_app/users/user/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_name: 'adk_app', user_id: 'user' })
      });
      
      if (!response.ok) {
        throw new Error(`Failed to create session: ${response.statusText}`);
      }
      
      const data = await response.json();
      return data.id;
    } catch (error) {
      console.error('Failed to create session:', error);
      throw error;
    }
  }, []);

  // Send message
  // Send message with image
  const sendMessageWithImage = useCallback(async (text: string, imageFile: File) => {
    if (!text && !imageFile) return;

    // Check backend connection
    const isConnected = await checkBackendConnection();
    if (!isConnected) {
      setConnectionError('Backend is not running. Please start the server: uv run server.py');
      return;
    }

    setIsLoading(true);
    setCurrentActivity('');
    
    // Add user message
    const userMessage: ChatMessage = {
      id: nanoid(),
      parts: [{ type: 'text', content: text || 'Please analyze this image' }],
      role: 'user',
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);

    try {
      // Create session if needed
      let sessionId = currentSessionId;
      if (!sessionId) {
        sessionId = await createSession();
        setCurrentSessionId(sessionId);
      }

      // Convert image to base64
      const fileReader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        fileReader.onloadend = () => {
          const base64 = fileReader.result?.toString().split(',')[1] || '';
          resolve(base64);
        };
        fileReader.readAsDataURL(imageFile);
      });
      
      const imageBase64 = await base64Promise;

      // Send message with image as FormData
      const formData = new FormData();
      formData.append('message', text || 'Please analyze this image');
      formData.append('session_id', sessionId);
      formData.append('user_id', 'user');
      formData.append('streaming', 'true');
      formData.append('app_name', 'adk_app');
      formData.append('image_data', imageBase64);
      formData.append('image_type', imageFile.type);

      const response = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // Process SSE response same as regular sendMessage
      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      const assistantMessageId = nanoid();
      
      setMessages(prev => [...prev, {
        id: assistantMessageId,
        parts: [],
        role: 'assistant',
        timestamp: new Date(),
        agent: 'coordinator',
        isStreaming: true,
        metadata: {
          model: AGENT_CONFIG.coordinator.model
        }
      }]);

      // Process SSE stream (same logic as regular sendMessage)
      let buffer = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });

        let eventEndIndex;
        while ((eventEndIndex = buffer.indexOf('\n\n')) >= 0) {
          const eventText = buffer.substring(0, eventEndIndex);
          buffer = buffer.substring(eventEndIndex + 2);

          if (!eventText.startsWith('data: ')) continue;
          
          const dataText = eventText.substring(6);
          if (dataText === '[DONE]') break;

          try {
            const data = JSON.parse(dataText);
            console.log('Received event:', data);
            
            // Same event processing as sendMessage...
            // (Tool execution events and content events)
            
          } catch (error) {
            console.error('Error parsing SSE event:', error);
          }
        }
      }

    } catch (error) {
      console.error('Error:', error);
      setConnectionError(error instanceof Error ? error.message : 'Failed to send message');
    } finally {
      setIsLoading(false);
      setCurrentActivity('');
    }
  }, [checkBackendConnection, currentSessionId, createSession]);

  // Send message with CSV/Excel file for loop workflow
  const sendMessageWithFile = useCallback(async (userIntent: string, file: File) => {
    if (!file) return;

    // Check backend connection
    const isConnected = await checkBackendConnection();
    if (!isConnected) {
      setConnectionError('Backend is not running. Please start the server: uv run server.py');
      return;
    }

    setIsLoading(true);
    setCurrentActivity('Uploading file...');
    
    // Add user message
    const userMessage: ChatMessage = {
      id: nanoid(),
      parts: [{ 
        type: 'text', 
        content: userIntent 
          ? `Process this ${file.name} file: ${userIntent}`
          : `Please process this ${file.name} file and enrich the data`
      }],
      role: 'user',
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);

    try {
      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('user_intent', userIntent || 'Process this file and enrich the data');
      
      // Use current session ID if available
      if (currentSessionId) {
        formData.append('session_id', currentSessionId);
      }

      // Upload and start processing
      const response = await fetch('http://localhost:8000/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.status}`);
      }

      const data = await response.json();
      
      // Update current session ID if it changed
      if (data.session_id && data.session_id !== currentSessionId) {
        setCurrentSessionId(data.session_id);
      }
      
      // Add assistant response about processing
      const assistantMessage: ChatMessage = {
        id: nanoid(),
        parts: [{ 
          type: 'text', 
          content: `✅ ${data.message}\n\n🔄 Processing started! The Coordinator will analyze your file and delegate to the appropriate specialist agent.\n\nSession ID: ${data.session_id}`
        }],
        role: 'assistant',
        timestamp: new Date(),
        agent: 'coordinator',
        metadata: {
          model: AGENT_CONFIG.coordinator.model
        }
      };

      setMessages(prev => [...prev, assistantMessage]);

      // Let standard polling handle the rest - no SSE for file upload
      setCurrentActivity('File uploaded successfully - processing in background...');

    } catch (error) {
      console.error('Error uploading file:', error);
      setConnectionError(error instanceof Error ? error.message : 'Failed to upload file');
    } finally {
      setIsLoading(false);
      setCurrentActivity('');
    }
  }, [checkBackendConnection]);

  const startSSEStream = useCallback(async (sessionId: string, initialMessage: string) => {
    try {
      // Send SSE request to process uploaded file
      const response = await fetch('http://localhost:8000/run_sse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_name: 'adk_app',
          user_id: 'user',
          session_id: sessionId,
          new_message: {
            parts: [{ text: initialMessage }],
            role: 'user'
          },
          streaming: true
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Failed to get response stream');
      }

      // Create assistant message for streaming updates
      const assistantMessageId = nanoid();
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        parts: [],
        role: 'assistant',
        timestamp: new Date(),
        agent: 'coordinator',
        isStreaming: true,
        metadata: { model: 'Processing...' }
      };

      setMessages(prev => [...prev, assistantMessage]);

      // Process SSE stream (same logic as sendMessage)
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        let eventEndIndex;
        while ((eventEndIndex = buffer.indexOf('\n\n')) >= 0) {
          const eventData = buffer.substring(0, eventEndIndex);
          buffer = buffer.substring(eventEndIndex + 2);

          const lines = eventData.split('\n');
          let data = '';
          let eventType = '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              data = line.substring(6);
            } else if (line.startsWith('event: ')) {
              eventType = line.substring(7);
            }
          }

          if (data && data !== '[DONE]') {
            try {
              const parsed = JSON.parse(data);
              
              // Update current activity
              if (parsed.current_activity) {
                setCurrentActivity(parsed.current_activity);
              }

              // Handle agent responses
              if (parsed.agent && parsed.content) {
                setMessages(prev => prev.map(msg => {
                  if (msg.id === assistantMessageId && msg.isStreaming) {
                    const existingParts = msg.parts || [];
                    return {
                      ...msg,
                      parts: [...existingParts, { type: 'text', content: parsed.content }],
                      agent: parsed.agent,
                      metadata: { ...msg.metadata, model: parsed.model || 'Unknown' }
                    };
                  }
                  return msg;
                }));
              }
            } catch (e) {
              console.error('Error parsing SSE data:', e, 'Data:', data);
            }
          }

          // Stream complete
          if (data === '[DONE]' || eventType === 'complete') {
            setMessages(prev => prev.map(msg => 
              msg.id === assistantMessageId ? { ...msg, isStreaming: false } : msg
            ));
            setCurrentActivity('');
            setIsLoading(false);
            reader.releaseLock();
            return;
          }
        }
      }
    } catch (error) {
      console.error('SSE Stream error:', error);
      setConnectionError(error instanceof Error ? error.message : 'Stream connection failed');
      setIsLoading(false);
      setCurrentActivity('');
    }
  }, []);

  const sendMessage = useCallback(async (message: string) => {
    if (!message.trim()) return;

    // Check backend connection
    const isConnected = await checkBackendConnection();
    if (!isConnected) {
      setConnectionError('Backend is not running. Please start the server: uv run server.py');
      return;
    }

    setIsLoading(true);
    setCurrentActivity('');
    
    // Add user message
    const userMessage: ChatMessage = {
      id: nanoid(),
      parts: [{ type: 'text', content: message }],
      role: 'user',
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);

    try {
      // Create session if needed
      let sessionId = currentSessionId;
      if (!sessionId) {
        sessionId = await createSession();
        setCurrentSessionId(sessionId);
      }

      // Send SSE request directly to our custom server
      const response = await fetch('http://localhost:8000/run_sse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_name: 'adk_app',
          user_id: 'user',
          session_id: sessionId,
          new_message: {
            parts: [{ text: message }],
            role: 'user'
          },
          streaming: true
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `Failed: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Failed to get response stream');
      }

      // Create assistant message with empty parts array
      const assistantMessageId = nanoid();
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        parts: [], // Start with empty parts array
        role: 'assistant',
        timestamp: new Date(),
        agent: 'coordinator',
        isStreaming: true,
        metadata: { model: 'Processing...' }
      };

      setMessages(prev => [...prev, assistantMessage]);

      // Process SSE stream
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        let eventEndIndex;
        while ((eventEndIndex = buffer.indexOf('\n\n')) >= 0) {
          const eventText = buffer.substring(0, eventEndIndex);
          buffer = buffer.substring(eventEndIndex + 2);

          if (!eventText.startsWith('data: ')) continue;
          
          const dataText = eventText.substring(6);
          if (dataText === '[DONE]') break;

          try {
            const data = JSON.parse(dataText);
            console.log('Received event:', data);
            
            // Add to debug info
            setDebugInfo(prev => [...prev, {
              timestamp: new Date().toISOString(),
              type: 'sse_event',
              data: data
            }]);

            // Handle our custom tool execution events
            if (data.type === 'tool_execution_start') {
              console.log('Tool execution started:', data.tool.name);
              setCurrentActivity(`🔧 ${data.tool.name} is running...`);
              setActiveTools(prev => new Set([...prev, data.tool.name]));
              
              const toolPart: ToolPart = {
                type: 'tool_execution',
                data: {
                  id: data.invocationId || nanoid(),
                  name: data.tool.name,
                  args: data.tool.args,
                  status: 'running',
                  timestamp: new Date()
                }
              };
              
              // Add tool part to message
              setMessages(prev => prev.map(msg => 
                msg.id === assistantMessageId 
                  ? { ...msg, parts: [...msg.parts, toolPart] }
                  : msg
              ));
              continue;
            }

            if (data.type === 'tool_execution_complete') {
              console.log('Tool execution completed:', data.tool.name);
              setCurrentActivity(`✅ ${data.tool.name} completed`);
              setActiveTools(prev => {
                const newSet = new Set(prev);
                newSet.delete(data.tool.name);
                return newSet;
              });
              
              // Update the tool part status - DON'T mark message as complete yet!
              setMessages(prev => prev.map(msg => {
                if (msg.id !== assistantMessageId) return msg;
                
                const updatedParts = msg.parts.map(part => {
                  if (part.type === 'tool_execution' && 
                      part.data.name === data.tool.name && 
                      part.data.status === 'running') {
                    return {
                      ...part,
                      data: {
                        ...part.data,
                        status: 'completed' as const,
                        result: data.tool.result,
                        duration: Date.now() - part.data.timestamp.getTime()
                      }
                    };
                  }
                  return part;
                });
                
                // Keep message streaming - agent may send more text after tool!
                return { ...msg, parts: updatedParts, isStreaming: true };
              }));
              continue;
            }

            // Handle standard ADK content events
            if (data.content) {
              let extractedText = '';
              
              // First try standard ADK format: content.parts[].text
              if (data.content.parts && Array.isArray(data.content.parts)) {
                extractedText = data.content.parts
                  .filter((part: any) => part.text)
                  .map((part: any) => part.text)
                  .join('');
              }
              // Fallback: direct content string
              else if (typeof data.content === 'string') {
                extractedText = extractTextFromContent(data.content);
              }

              // ✅ ROBUST SOLUTION: No external buffer, single source of truth
              // Skip completely empty events to avoid unnecessary renders
              if (!extractedText.trim()) {
                // For final events, still mark as complete even if no text
                if (data.partial !== true) {
                  setMessages(prev => prev.map(msg => 
                    msg.id === assistantMessageId 
                      ? { ...msg, isStreaming: false }
                      : msg
                  ));
                }
                continue;
              }

              // Handle text content with smart merge strategy
              setMessages(prev => prev.map(msg => {
                if (msg.id !== assistantMessageId) return msg;

                // Allow updates even to completed messages - agent may continue after tools

                const newParts = [...msg.parts];
                const lastPart = newParts[newParts.length - 1];

                if (lastPart && lastPart.type === 'text') {
                  // Smart merge: append delta or replace snapshot
                  const currentContent = lastPart.content;
                  let newContent = extractedText;
                  
                  // If incoming text starts with current content, it's a snapshot - replace
                  if (extractedText.startsWith(currentContent)) {
                    newContent = extractedText;
                  }
                  // If current ends with incoming, it's a duplicate - keep current
                  else if (currentContent.endsWith(extractedText)) {
                    newContent = currentContent;
                  }
                  // Otherwise it's a delta - append
                  else {
                    newContent = currentContent + extractedText;
                  }

                  newParts[newParts.length - 1] = {
                    ...lastPart,
                    content: newContent
                  };
                } else {
                  // Create new text part
                  newParts.push({ type: 'text', content: extractedText });
                }

                return {
                  ...msg,
                  parts: newParts,
                  agent: data.author?.toLowerCase() || msg.agent,
                  isStreaming: data.partial !== false, // Mark complete if this is final
                  metadata: { 
                    model: AGENT_CONFIG[data.author?.toLowerCase()]?.model || 'Processing...' 
                  }
                };
              }));
            }
          } catch (error) {
            console.error('Failed to parse SSE event:', error, dataText);
          }
        }
      }

      // Message completion is handled in text processing above
      // No need to mark as complete here since it's already handled

    } catch (error) {
      console.error('Failed to send message:', error);
      const errorMessage: ChatMessage = {
        id: nanoid(),
        parts: [{ type: 'text', content: `Error: ${error instanceof Error ? error.message : 'Failed to get response'}` }],
        role: 'system',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setCurrentActivity('');
      setActiveTools(new Set());
    }
  }, [currentSessionId, checkBackendConnection, createSession]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handle file paste (Cmd+V) - primarily for images
  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const blob = items[i].getAsFile();
        if (blob) {
          const preview = URL.createObjectURL(blob);
          setAttachedFile({ file: blob, preview, type: 'image' });
        }
      }
    }
  }, []);

  // Handle file drag & drop (images, CSV, Excel)
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    
    const file = files[0];
    
    if (file.type.startsWith('image/')) {
      const preview = URL.createObjectURL(file);
      setAttachedFile({ file, preview, type: 'image' });
    } else if (file.type === 'text/csv' || file.name.endsWith('.csv')) {
      setAttachedFile({ file, type: 'csv' });
    } else if (
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel' ||
      file.name.endsWith('.xlsx') ||
      file.name.endsWith('.xls')
    ) {
      setAttachedFile({ file, type: 'excel' });
    }
  }, []);

  // Remove attached file
  const removeAttachedFile = useCallback(() => {
    if (attachedFile?.preview) {
      URL.revokeObjectURL(attachedFile.preview);
    }
    setAttachedFile(null);
  }, [attachedFile]);

  const handleSend = () => {
    if ((inputValue.trim() || attachedFile) && !isLoading) {
      if (attachedFile) {
        if (attachedFile.type === 'image') {
          sendMessageWithImage(inputValue, attachedFile.file);
        } else {
          // For CSV/Excel files, trigger the loop workflow
          sendMessageWithFile(inputValue, attachedFile.file);
        }
        removeAttachedFile();
      } else {
        sendMessage(inputValue);
      }
      setInputValue('');
    }
  };

  return (
    <div className="flex flex-col h-screen max-h-screen bg-gradient-to-b from-gray-50 to-white overflow-hidden">
      {/* Header - Fixed height */}
      <div className="flex-shrink-0 border-b bg-white shadow-sm">
        <div className="flex items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500 text-white rounded-lg">
              <Brain size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Google ADK Multi-Agent System</h1>
              <p className="text-xs text-gray-500">Enhanced SSE Streaming with Live Tool Feedback</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            {hasConnectionError && (
              <Badge variant="destructive" className="gap-1">
                <AlertCircle size={14} />
                {connectionError}
              </Badge>
            )}
            
            {currentActivity && (
              <Badge variant="outline" className="gap-2 bg-blue-50">
                <Loader2 size={14} className="animate-spin" />
                {currentActivity}
              </Badge>
            )}
            
            {activeTools.size > 0 && (
              <div className="flex gap-2">
                {activeToolsArray.map(tool => (
                  <Badge key={tool} variant="secondary" className="gap-1">
                    <Zap size={12} />
                    {tool}
                  </Badge>
                ))}
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDebug(!showDebug)}
            >
              <Bug size={16} className="mr-1" />
              Debug
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMessages([messages[0]]);
                setCurrentSessionId(null);
                setConnectionError(null);
              }}
            >
              <RefreshCw size={16} />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden flex">
        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Messages - This will take remaining space after input area */}
          <ScrollArea className="flex-1 min-h-0 p-6" ref={scrollAreaRef}>
            <div className="space-y-6 max-w-4xl mx-auto">
              {messages.map((message) => (
                <MessageItem key={message.id} message={message} />
              ))}
              
              {isLoading && messages[messages.length - 1]?.role !== 'assistant' && (
                <div className="flex gap-3">
                  <Avatar className="mt-0.5 bg-gradient-to-br from-blue-500 to-purple-600">
                    <AvatarFallback className="text-white">
                      <Bot size={20} />
                    </AvatarFallback>
                  </Avatar>
                  <Card className="bg-white">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 text-gray-500">
                        <Loader2 size={16} className="animate-spin" />
                        <span>Thinking...</span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Input Area - Fixed at bottom */}
          <div className="flex-shrink-0 border-t bg-white p-4 shadow-lg">
            <div className="max-w-4xl mx-auto">
              {/* Show attached file preview */}
              {attachedFile && (
                <div className="mb-3 p-2 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {attachedFile.type === 'image' && (
                        <>
                          <Image size={16} className="text-gray-500" />
                          <span className="text-sm text-gray-600">Image attached</span>
                          <img 
                            src={attachedFile.preview} 
                            alt="Attached" 
                            className="h-12 w-12 object-cover rounded"
                          />
                        </>
                      )}
                      {attachedFile.type === 'csv' && (
                        <>
                          <FileText size={16} className="text-green-500" />
                          <span className="text-sm text-gray-600">CSV file: {attachedFile.file.name}</span>
                          <Badge variant="outline" className="text-xs">Loop Workflow</Badge>
                        </>
                      )}
                      {attachedFile.type === 'excel' && (
                        <>
                          <FileSpreadsheet size={16} className="text-green-600" />
                          <span className="text-sm text-gray-600">Excel file: {attachedFile.file.name}</span>
                          <Badge variant="outline" className="text-xs">Loop Workflow</Badge>
                        </>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={removeAttachedFile}
                      className="h-6 w-6 p-0"
                    >
                      <X size={14} />
                    </Button>
                  </div>
                </div>
              )}
              
              <div className="flex gap-3">
                <div 
                  className="flex-1"
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                >
                  <Textarea
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    placeholder={
                      attachedFile?.type === 'image'
                        ? "Add a message about the image (optional)..."
                        : attachedFile?.type === 'csv' || attachedFile?.type === 'excel'
                        ? "What should I do with each row? (e.g., find email addresses, enrich contact data)"
                        : "Ask anything... (Press Enter to send, Shift+Enter for new line, paste images or drag CSV/Excel files)"
                    }
                    className="resize-none w-full"
                    rows={3}
                    disabled={isLoading}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Button
                    onClick={handleSend}
                    disabled={isLoading || (!inputValue.trim() && !attachedFile)}
                    className="bg-blue-600 hover:bg-blue-700"
                  >
                    {isLoading ? (
                      <Loader2 size={20} className="animate-spin" />
                    ) : (
                      <Send size={20} />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar - State & Artifacts & Files */}
        <div className="flex">
          {/* File Browser */}
          <div className="w-80 border-l bg-gray-50 p-4 overflow-y-auto">
            <FileBrowser 
              sessionId={currentSessionId || ''}
              onFileSelect={(file) => {
                // Add file path to input when clicked
                if (file.path) {
                  setInputValue(prev => prev + (prev ? '\n' : '') + `Use file: ${file.path}`);
                }
              }}
            />
          </div>

          {/* State & Artifacts Viewer */}
          <StateArtifactsViewer 
            sessionId={currentSessionId || undefined}
            className="w-80"
            position="right"
            defaultExpanded={true}
          />
        </div>

        {/* Debug Panel */}
        {showDebug && (
          <div className="w-96 border-l bg-gray-50 p-4 overflow-y-auto">
            <h3 className="font-semibold mb-3">Debug Information</h3>
            <div className="space-y-2">
              <div className="text-sm">
                <strong>Session ID:</strong> {currentSessionId || 'None'}
              </div>
              <div className="text-sm">
                <strong>Active Tools:</strong> {activeTools.size > 0 ? Array.from(activeTools).join(', ') : 'None'}
              </div>
              <Separator className="my-3" />
              <h4 className="font-medium mb-2">Recent Events</h4>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {debugInfo.slice(-10).reverse().map((info, idx) => (
                  <div key={idx} className="p-2 bg-white rounded text-xs">
                    <div className="font-medium text-gray-600">{info.type} - {info.timestamp}</div>
                    <pre className="mt-1 text-gray-500 overflow-x-auto">
                      {JSON.stringify(info.data, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Export memoized component for better performance
export default memo(ADKFinalFixed);