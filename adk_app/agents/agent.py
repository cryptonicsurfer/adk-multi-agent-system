from google.adk.agents import LlmAgent
from google.adk.tools import agent_tool
from adk_app.models import AgentModelRecommendations
from adk_app.tools.artifact_file_bridge import list_files_and_artifacts_tool
from adk_app.tools.artifact_promotion import promote_upload_tool, list_artifacts_tool
from adk_app.tools.artifact_debug import debug_list_artifacts_tool, upload_file_to_artifact_tool, test_artifact_load_tool
from adk_app.tools.simple_data_processor import simple_data_processor_tool

# Import specialists
from specialists.image_agent.agent import agent as image_agent
from specialists.research_agent.agent import agent as research_agent

# CSV processing tools are now part of DataProcessingSpecialist

root_agent = LlmAgent(
    name="Coordinator",
    model=AgentModelRecommendations.get_recommended_model("coordinator"),
    description="A smart coordinator that analyzes user requests and delegates tasks to specialized agents.",
    instruction=(
        "You are the master coordinator. Your goal is to understand the user's request and delegate tasks to specialized agents.\n\n"
        "**IMPORTANT: ADK ARTIFACT WORKFLOW**\n"
        "1. When user uploads files, they appear as 'Temporary Files' - NOT as artifacts yet!\n"
        "2. You MUST use `promote_upload_to_artifact` tool first to make uploaded files accessible to specialists.\n"
        "3. Only after promotion can specialists access the files via `file_read_artifact_tool`.\n\n"
        "**YOUR WORKFLOW:**\n"
        "1. User uploads file → Use `promote_upload_to_artifact` to make it an artifact\n"
        "2. Use `list_artifacts_tool` to confirm artifact was created\n"
        "3. Delegate to appropriate specialist with the artifact name\n\n"
        "**DELEGATION LOGIC:**\n"
        "- **Images/PDFs**: Delegate to `ImageExtractionSpecialist`\n"
        "- **CSV/Excel files**: Use `process_csv_data` tool for direct processing\n"
        "- **Research tasks**: Delegate to `ResearchSpecialist`\n\n"
        "**CRITICAL**: Always promote uploads to artifacts first, or specialists will fail!"
    ),
    tools=[
        # Tools for file and artifact management
        list_files_and_artifacts_tool,
        promote_upload_tool,
        list_artifacts_tool,
        
        # Debug tools for testing artifact system
        debug_list_artifacts_tool,
        upload_file_to_artifact_tool,
        test_artifact_load_tool,
        
        # Data processing tool (replaces broken DataProcessingSpecialist)
        simple_data_processor_tool,
        
        # Specialists as tools
        agent_tool.AgentTool(agent=image_agent),
        agent_tool.AgentTool(agent=research_agent)
    ]
)