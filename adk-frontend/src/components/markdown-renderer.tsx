'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

interface MarkdownRendererProps {
  content: string;
  className?: string;
  isDark?: boolean;
}

export default function MarkdownRenderer({ 
  content, 
  className,
  isDark = false 
}: MarkdownRendererProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      className={cn(
        "prose prose-sm max-w-none",
        isDark ? "prose-invert" : "",
        className
      )}
      components={{
        // Custom renderers for markdown elements
        h1: ({ children }) => (
          <h1 className={cn("text-2xl font-bold mb-4", isDark ? "text-white" : "text-gray-900")}>
            {children}
          </h1>
        ),
        h2: ({ children }) => (
          <h2 className={cn("text-xl font-bold mb-3 mt-6", isDark ? "text-white" : "text-gray-900")}>
            {children}
          </h2>
        ),
        h3: ({ children }) => (
          <h3 className={cn("text-lg font-semibold mb-2 mt-4", isDark ? "text-white" : "text-gray-800")}>
            {children}
          </h3>
        ),
        h4: ({ children }) => (
          <h4 className={cn("text-base font-semibold mb-2 mt-3", isDark ? "text-white" : "text-gray-800")}>
            {children}
          </h4>
        ),
        p: ({ children }) => (
          <p className={cn("mb-3 leading-relaxed", isDark ? "text-white" : "text-gray-700")}>
            {children}
          </p>
        ),
        ul: ({ children }) => (
          <ul className={cn("mb-3 ml-6 list-disc space-y-1", isDark ? "text-white" : "text-gray-700")}>
            {children}
          </ul>
        ),
        ol: ({ children }) => (
          <ol className={cn("mb-3 ml-6 list-decimal space-y-1", isDark ? "text-white" : "text-gray-700")}>
            {children}
          </ol>
        ),
        li: ({ children }) => (
          <li className={cn("leading-relaxed", isDark ? "text-white" : "text-gray-700")}>
            {children}
          </li>
        ),
        strong: ({ children }) => (
          <strong className={cn("font-semibold", isDark ? "text-white" : "text-gray-900")}>
            {children}
          </strong>
        ),
        em: ({ children }) => (
          <em className="italic">{children}</em>
        ),
        code: ({ children, className: codeClassName }) => {
          // Inline code vs code block detection
          const isInline = !codeClassName;
          
          if (isInline) {
            return (
              <code className={cn(
                "px-1.5 py-0.5 rounded text-sm font-mono",
                isDark 
                  ? "bg-gray-700 text-blue-300" 
                  : "bg-gray-100 text-blue-600"
              )}>
                {children}
              </code>
            );
          }
          
          return (
            <code className={cn(
              "block p-3 rounded text-sm font-mono overflow-x-auto",
              isDark 
                ? "bg-gray-800 text-gray-300" 
                : "bg-gray-50 text-gray-800"
            )}>
              {children}
            </code>
          );
        },
        pre: ({ children }) => (
          <pre className={cn(
            "mb-4 rounded overflow-x-auto",
            isDark ? "bg-gray-800" : "bg-gray-50"
          )}>
            {children}
          </pre>
        ),
        blockquote: ({ children }) => (
          <blockquote className={cn(
            "pl-4 border-l-4 mb-3 italic",
            isDark 
              ? "border-gray-600 text-gray-300" 
              : "border-gray-300 text-gray-600"
          )}>
            {children}
          </blockquote>
        ),
        hr: () => (
          <hr className={cn(
            "my-4 border-t",
            isDark ? "border-gray-700" : "border-gray-200"
          )} />
        ),
        a: ({ href, children }) => (
          <a 
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "underline hover:no-underline transition-colors",
              isDark 
                ? "text-blue-400 hover:text-blue-300" 
                : "text-blue-600 hover:text-blue-700"
            )}
          >
            {children}
          </a>
        ),
        table: ({ children }) => (
          <div className="overflow-x-auto mb-4">
            <table className={cn(
              "min-w-full divide-y",
              isDark ? "divide-gray-700" : "divide-gray-200"
            )}>
              {children}
            </table>
          </div>
        ),
        thead: ({ children }) => (
          <thead className={cn(
            isDark ? "bg-gray-800" : "bg-gray-50"
          )}>
            {children}
          </thead>
        ),
        tbody: ({ children }) => (
          <tbody className={cn(
            "divide-y",
            isDark ? "divide-gray-700" : "divide-gray-200"
          )}>
            {children}
          </tbody>
        ),
        tr: ({ children }) => (
          <tr>{children}</tr>
        ),
        th: ({ children }) => (
          <th className={cn(
            "px-3 py-2 text-left text-xs font-medium uppercase tracking-wider",
            isDark ? "text-gray-300" : "text-gray-700"
          )}>
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className={cn(
            "px-3 py-2 text-sm",
            isDark ? "text-gray-300" : "text-gray-700"
          )}>
            {children}
          </td>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
}