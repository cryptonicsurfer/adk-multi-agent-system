# ADK Multi-Agent Frontend

En modern React/Next.js frontend för Google ADK multi-agent systemet med ren design och realtids-chat funktionalitet.

## ✨ Features

- **🤖 Multi-Agent Chat**: Realtidskommunikation med specialiserade AI-agenter
- **🎨 Clean Design**: Modern UI med shadcn/ui komponenter och Tailwind CSS
- **⚡ Smart Routing**: Visuell indikation av vilken agent som hanterar olika uppgifter
- **📱 Responsive**: Fungerar på desktop, tablet och mobil
- **🔄 Streaming**: Realtids streaming av AI-svar
- **🛠 Tool Visualization**: Visar vilka verktyg som används under uppgiftens gång
- **📁 Artifact Management**: Hantering av filer och data skapade av agenter

## 🚀 Quick Start

### Förutsättningar

- Node.js 18+ 
- ADK backend som körs på port 8000

### Installation

```bash
cd adk-frontend
npm install
npm run dev
```

Öppna http://localhost:3000 i din webbläsare.

## 🏗 Arkitektur

### Komponenter

- **ADKChat**: Huvudkomponent för chat-interfacet
- **Message Components**: Rendering av meddelanden från användare och agenter
- **Agent Indicators**: Visuella indikatorer för olika agenttyper

### Agent Types

- **🧠 Coordinator** (Claude Sonnet 4): Huvudorchestrator för komplexa uppgifter
- **🔍 Researcher** (Gemini 2.0 Flash): Informationssökning och datainhämtning  
- **📈 Synthesizer** (Gemini 2.5 Flash): Sammanställning och analys
- **✏️ Editor** (Gemini 2.0 Flash): Innehållsredigering och formatering
- **⚙️ Critic** (Gemini 2.0 Flash): Kvalitetsgranskning
- **🔄 Workflow Creator** (Claude Sonnet 4): Dynamisk skapande av arbetsflöden

## 🎨 Design System

Använder shadcn/ui för konsistent och tillgänglig UI:

- **Färgtema**: Neutral med mörklägesstöd
- **Typografi**: System fonts med fallbacks
- **Ikoner**: Lucide React för konsistenta ikoner
- **Layout**: Flexbox och CSS Grid för responsiv design

## 🔌 API Integration

Kommunicerar med ADK backend via:

- **Sessions API**: Skapar och hanterar chat-sessioner
- **Streaming API**: Realtids meddelanden via Server-Sent Events
- **State Management**: Hanterar session state och artifacts

### Exempel API Anrop

```typescript
// Skapa session
POST /apps/adk_app/users/user/sessions
{
  "input": "Initialize session",
  "config": {}
}

// Streaming chat
POST /run_sse
{
  "appName": "adk_app",
  "userId": "user",
  "sessionId": "session-id",
  "newMessage": {
    "parts": [{"text": "Din fråga här"}],
    "role": "user"
  },
  "streaming": true
}
```

## 🧪 Testexempel

### Enkla uppgifter
```
"Skapa en fil med information om Python programmering"
```

### Komplexa arbetsflöden
```
"Analysera konkurrenterna till Tesla inom elbilar och skapa en detaljerad marknadsrapport"
```

### Dynamiska arbetsflöden
```
"Sätt upp ett övervakningssystem för patent inom kvantdatorer från Google, IBM och Microsoft"
```

## 📁 Projektstruktur

```
adk-frontend/
├── src/
│   ├── app/                 # Next.js 13+ app directory
│   │   ├── globals.css     # Global styles och tema
│   │   ├── layout.tsx      # Root layout
│   │   └── page.tsx        # Hemsida
│   ├── components/
│   │   ├── ui/             # shadcn/ui komponenter
│   │   └── adk-chat.tsx    # Huvudchat-komponent
│   └── lib/
│       └── utils.ts        # Hjälpfunktioner
├── public/                 # Statiska filer
└── package.json           # Dependencies och scripts
```

## 🤝 Bidrag

1. Forka projektet
2. Skapa feature branch (`git checkout -b feature/amazing-feature`)
3. Commit ändringar (`git commit -m 'Add amazing feature'`)
4. Push till branch (`git push origin feature/amazing-feature`)
5. Öppna Pull Request

## 📄 Licens

Detta projekt är licensierat under MIT License.

## 🔗 Relaterade Projekt

- [Google ADK Backend](../adk_app/) - Multi-agent backend system
- [ADK Documentation](https://github.com/google/adk) - Google Agent Development Kit
