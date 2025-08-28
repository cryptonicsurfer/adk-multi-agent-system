'use client';

import { memo, useState, useEffect } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { 
  Bot, 
  User, 
  Loader2, 
  CheckCircle, 
  AlertCircle,
  Brain,
  Search,
  FileText,
  TrendingUp,
  Workflow
} from 'lucide-react';
import { cn } from '@/lib/utils';
import MarkdownRenderer from './markdown-renderer';

// Types (copied from main component)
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
  parts: MessagePart[];
  role: MessageRole;
  timestamp: Date;
  agent?: AgentType;
  isStreaming?: boolean;
  metadata?: {
    model: string;
  };
}

// Agent configuration (copied from main component)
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

interface MessageItemProps {
  message: ChatMessage;
}

// Helper component for agent icons (memoized)
const AgentIcon = memo(({ agent }: { agent: string }) => {
  const config = AGENT_CONFIG[agent];
  if (!config) return <Bot size={20} />;
  
  const Icon = config.icon;
  return <Icon size={20} />;
});

AgentIcon.displayName = 'AgentIcon';

// Memoized tool execution component with collapsible details
const ToolExecutionItem = memo(({ tool }: { tool: ToolExecution }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const hasDetails = (tool.args && Object.keys(tool.args).length > 0) || (tool.status === 'completed' && tool.result);

  return (
    <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
      <button
        onClick={() => hasDetails && setIsExpanded(!isExpanded)}
        className={cn(
          "w-full flex items-center gap-2",
          hasDetails && "hover:bg-gray-100 rounded p-1 -m-1 transition-colors"
        )}
        disabled={!hasDetails}
      >
        {hasDetails && (
          isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />
        )}
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          {tool.status === 'running' ? (
            <Loader2 size={14} className="animate-spin text-blue-500" />
          ) : tool.status === 'completed' ? (
            <CheckCircle size={14} className="text-green-500" />
          ) : (
            <AlertCircle size={14} className="text-red-500" />
          )}
          <span className="font-mono">{tool.name}</span>
        </div>
        {tool.duration && (
          <span className="text-xs text-gray-500 ml-auto">
            {tool.duration}ms
          </span>
        )}
      </button>
      
      {/* Collapsible details */}
      {isExpanded && hasDetails && (
        <div className="mt-2 space-y-2">
          {/* Show arguments if present */}
          {tool.args && Object.keys(tool.args).length > 0 && (
            <div className="p-2 bg-white rounded text-xs font-mono text-gray-600 overflow-x-auto">
              <div className="font-medium text-gray-700 mb-1">Arguments:</div>
              <pre>{JSON.stringify(tool.args, null, 2)}</pre>
            </div>
          )}
          
          {/* Show result if completed */}
          {tool.status === 'completed' && tool.result && (
            <div className="p-2 bg-green-50 rounded text-xs text-gray-600">
              <div className="font-medium text-green-700 mb-1">Result:</div>
              <pre className="overflow-x-auto">
                {typeof tool.result === 'object' 
                  ? JSON.stringify(tool.result, null, 2) 
                  : tool.result}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

ToolExecutionItem.displayName = 'ToolExecutionItem';

// Client-safe timestamp hook
const useClientTimestamp = (timestamp: Date) => {
  const [clientTime, setClientTime] = useState<string>('');

  useEffect(() => {
    setClientTime(timestamp.toLocaleTimeString());
  }, [timestamp]);

  return clientTime;
};

// Main memoized message component
const MessageItem = memo(({ message }: MessageItemProps) => {
  const timestampString = useClientTimestamp(message.timestamp);
  
  return (
    <div
      className={cn(
        "flex gap-3",
        message.role === 'user' && "justify-end"
      )}
    >
      {message.role !== 'user' && (
        <Avatar className={cn(
          "mt-0.5",
          message.agent && AGENT_CONFIG[message.agent]?.color
        )}>
          <AvatarFallback className="bg-gradient-to-br from-blue-500 to-purple-600 text-white">
            {message.agent ? (
              <AgentIcon agent={message.agent} />
            ) : (
              <Bot size={20} />
            )}
          </AvatarFallback>
        </Avatar>
      )}
      
      <div className={cn(
        "flex-1 max-w-[70%]",
        message.role === 'user' && "flex justify-end"
      )}>
        <Card className={cn(
          message.role === 'user' 
            ? "bg-blue-600 text-white" 
            : message.role === 'system'
            ? "bg-red-50 border-red-200"
            : "bg-white"
        )}>
          <CardContent className="p-4 space-y-3">
            {/* Render parts in sequence */}
            {message.parts.map((part, index) => {
              if (part.type === 'text') {
                return (
                  <div key={index} className="relative">
                    <MarkdownRenderer 
                      content={part.content}
                      isDark={message.role === 'user'}
                      className={cn(
                        message.role === 'user' ? "text-white [&>*]:text-white" : "text-gray-800"
                      )}
                    />
                    {message.isStreaming && index === message.parts.length - 1 && (
                      <span className="ml-1 inline-block w-2 h-4 bg-current animate-pulse" />
                    )}
                  </div>
                );
              }
              
              if (part.type === 'tool_execution') {
                return <ToolExecutionItem key={index} tool={part.data} />;
              }
              
              return null;
            })}
            
            {/* Enhanced Metadata */}
            {message.metadata && (
              <div className="flex items-center justify-between pt-2 border-t">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {message.agent ? AGENT_CONFIG[message.agent]?.name : 'Assistant'}
                  </Badge>
                  
                  {/* Model Badge with Provider Info */}
                  {message.agent && AGENT_CONFIG[message.agent] && (
                    <Badge 
                      variant="outline" 
                      className={cn(
                        "text-xs flex items-center gap-1",
                        AGENT_CONFIG[message.agent]?.provider === 'Anthropic' && "border-purple-200 text-purple-700 bg-purple-50",
                        AGENT_CONFIG[message.agent]?.provider === 'Google' && "border-blue-200 text-blue-700 bg-blue-50"
                      )}
                    >
                      <span className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        AGENT_CONFIG[message.agent]?.tier === 'very_smart' && "bg-red-400",
                        AGENT_CONFIG[message.agent]?.tier === 'smart_fast' && "bg-yellow-400", 
                        AGENT_CONFIG[message.agent]?.tier === 'fast' && "bg-green-400"
                      )} />
                      {AGENT_CONFIG[message.agent]?.model || message.metadata.model}
                    </Badge>
                  )}
                  
                  {/* Performance Tier Badge */}
                  {message.agent && AGENT_CONFIG[message.agent]?.tier && (
                    <Badge 
                      variant="secondary"
                      className={cn(
                        "text-xs",
                        AGENT_CONFIG[message.agent]?.tier === 'very_smart' && "bg-red-100 text-red-700",
                        AGENT_CONFIG[message.agent]?.tier === 'smart_fast' && "bg-yellow-100 text-yellow-700",
                        AGENT_CONFIG[message.agent]?.tier === 'fast' && "bg-green-100 text-green-700"
                      )}
                    >
                      {AGENT_CONFIG[message.agent]?.tier?.replace('_', ' ')}
                    </Badge>
                  )}
                </div>
                
                <span className="text-xs text-gray-400">
                  {timestampString}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      
      {message.role === 'user' && (
        <Avatar className="mt-0.5">
          <AvatarFallback className="bg-gray-100">
            <User size={20} />
          </AvatarFallback>
        </Avatar>
      )}
    </div>
  );
});

MessageItem.displayName = 'MessageItem';

export default MessageItem;