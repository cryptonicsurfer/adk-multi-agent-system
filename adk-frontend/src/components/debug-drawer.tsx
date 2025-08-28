'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { 
  ChevronRight, 
  ChevronLeft, 
  Bug, 
  Database,
  FileText,
  Activity,
  Code,
  Zap,
  Clock
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ToolCall {
  id: string;
  name: string;
  args: any;
  timestamp: Date;
  status: 'pending' | 'running' | 'completed' | 'failed';
  result?: any;
  duration?: number;
}

interface DebugDrawerProps {
  sessionId: string | null;
  sessionState: any;
  toolCalls: ToolCall[];
  artifacts: Array<{
    key: string;
    type: string;
    size?: number;
  }>;
  events: any[];
}

export function DebugDrawer({ 
  sessionId, 
  sessionState, 
  toolCalls, 
  artifacts,
  events
}: DebugDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'state' | 'tools' | 'artifacts' | 'events'>('tools');

  const tabs = [
    { id: 'tools', label: 'Tool Calls', icon: Zap, count: toolCalls.length },
    { id: 'state', label: 'Session State', icon: Database, count: Object.keys(sessionState).length },
    { id: 'artifacts', label: 'Artifacts', icon: FileText, count: artifacts.length },
    { id: 'events', label: 'Events', icon: Activity, count: events.length },
  ];

  return (
    <>
      {/* Toggle Button */}
      <Button
        variant="outline"
        size="icon"
        className={cn(
          "fixed left-0 top-1/2 -translate-y-1/2 z-50 transition-all",
          isOpen ? "left-[400px]" : "left-0"
        )}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
      </Button>

      {/* Drawer */}
      <div className={cn(
        "fixed left-0 top-0 h-full w-[400px] bg-background border-r shadow-lg z-40 transition-transform duration-300",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Header */}
        <div className="border-b p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Bug className="h-5 w-5" />
              <h2 className="font-semibold">Debug Panel</h2>
            </div>
            {sessionId && (
              <Badge variant="outline" className="text-xs font-mono">
                {sessionId.slice(0, 8)}...
              </Badge>
            )}
          </div>

          {/* Tabs */}
          <div className="flex gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  variant={activeTab === tab.id ? "default" : "ghost"}
                  size="sm"
                  className="flex-1 justify-center"
                  onClick={() => setActiveTab(tab.id as any)}
                >
                  <Icon className="h-4 w-4 mr-1" />
                  <span className="text-xs">{tab.label}</span>
                  {tab.count > 0 && (
                    <Badge variant="secondary" className="ml-1 h-4 px-1 text-xs">
                      {tab.count}
                    </Badge>
                  )}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <ScrollArea className="h-[calc(100%-120px)]">
          <div className="p-4">
            {/* Tool Calls Tab */}
            {activeTab === 'tools' && (
              <div className="space-y-3">
                {toolCalls.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No tool calls yet</p>
                ) : (
                  toolCalls.map((call) => (
                    <div key={call.id} className="border rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Zap className={cn(
                            "h-4 w-4",
                            call.status === 'running' && "animate-pulse text-yellow-500",
                            call.status === 'completed' && "text-green-500",
                            call.status === 'failed' && "text-red-500"
                          )} />
                          <span className="font-mono text-sm font-medium">
                            {call.name}
                          </span>
                        </div>
                        <Badge variant={
                          call.status === 'running' ? 'default' :
                          call.status === 'completed' ? 'secondary' :
                          call.status === 'failed' ? 'destructive' : 'outline'
                        } className="text-xs">
                          {call.status}
                        </Badge>
                      </div>
                      
                      {call.args && Object.keys(call.args).length > 0 && (
                        <div className="bg-muted/50 rounded p-2">
                          <span className="text-xs text-muted-foreground">Arguments:</span>
                          <pre className="text-xs mt-1 overflow-auto">
                            {JSON.stringify(call.args, null, 2)}
                          </pre>
                        </div>
                      )}

                      {call.result && (
                        <div className="bg-muted/50 rounded p-2">
                          <span className="text-xs text-muted-foreground">Result:</span>
                          <pre className="text-xs mt-1 overflow-auto">
                            {JSON.stringify(call.result, null, 2)}
                          </pre>
                        </div>
                      )}

                      {call.duration && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          <span>{call.duration}ms</span>
                        </div>
                      )}

                      <div className="text-xs text-muted-foreground">
                        {call.timestamp.toLocaleTimeString('sv-SE')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Session State Tab */}
            {activeTab === 'state' && (
              <div className="space-y-3">
                {Object.keys(sessionState).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No session state</p>
                ) : (
                  <div className="bg-muted/50 rounded p-3">
                    <pre className="text-xs overflow-auto">
                      {JSON.stringify(sessionState, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Artifacts Tab */}
            {activeTab === 'artifacts' && (
              <div className="space-y-3">
                {artifacts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No artifacts created</p>
                ) : (
                  artifacts.map((artifact, index) => (
                    <div key={index} className="border rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4" />
                          <span className="font-mono text-sm">{artifact.key}</span>
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {artifact.type}
                        </Badge>
                      </div>
                      {artifact.size && (
                        <div className="text-xs text-muted-foreground">
                          Size: {artifact.size} bytes
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Events Tab */}
            {activeTab === 'events' && (
              <div className="space-y-3">
                {events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No events logged</p>
                ) : (
                  events.map((event, index) => (
                    <div key={index} className="border rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm">{event.type || 'Event'}</span>
                        <Badge variant="outline" className="text-xs">
                          {new Date(event.timestamp).toLocaleTimeString('sv-SE')}
                        </Badge>
                      </div>
                      {event.data && (
                        <div className="bg-muted/50 rounded p-2">
                          <pre className="text-xs overflow-auto">
                            {JSON.stringify(event.data, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  );
}