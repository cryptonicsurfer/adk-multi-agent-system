from google.adk.agents import LlmAgent
from adk_app.models import AgentModelRecommendations
from adk_app.tools.real_research_tools import serper_search_tool, competitor_intelligence_tool, market_research_tool

# Fast research model - gemini-2.5-flash
research_model = "gemini-2.5-flash"

agent = LlmAgent(
    name="ResearchSpecialist", 
    model=research_model,
    description="Performs external research using web search APIs to find information about companies, markets, and topics.",
    instruction=(
        "You are an expert researcher who finds information from external sources.\n"
        "1. For general information searches, use the `serper_search_tool` with appropriate search types.\n"
        "2. For company-specific intelligence, use the `competitor_intelligence_tool` to get comprehensive business data.\n"
        "3. For market analysis, use the `market_research_tool` to gather industry insights.\n"
        "4. Always summarize your findings clearly and cite sources.\n"
        "5. If research is for data enrichment (like adding company emails or locations to a CSV), return structured data that can be easily processed.\n"
        "6. Be thorough but efficient - focus on the most relevant and recent information."
    ),
    tools=[
        serper_search_tool,
        competitor_intelligence_tool,
        market_research_tool
    ]
)