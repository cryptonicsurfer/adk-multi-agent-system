from google.adk.agents import LlmAgent
from adk_app.models import AgentModelRecommendations
from adk_app.tools.artifact_file_bridge import file_read_artifact_tool, artifact_write_tool
from adk_app.tools.csv_processing import csv_add_workplace_tool, csv_read_tool

# Fast data processing model - gemini-2.5-flash
data_model = "gemini-2.5-flash"

agent = LlmAgent(
    name="DataProcessingSpecialist",
    model=data_model,
    description="Processes CSV and Excel files, performs data cleaning, filtering, and enrichment operations.",
    instruction=(
        "You are an expert at processing structured data files like CSV and Excel.\n\n"
        "**CRITICAL: ARTIFACT ACCESS WORKFLOW**\n"
        "1. Use `file_read_artifact_tool` to read files from artifacts (NOT Python file operations)\n"
        "2. Process data using Python/pandas after loading from artifacts\n"
        "3. Use `artifact_write_tool` to save results back as downloadable artifacts\n\n"
        "**YOUR CAPABILITIES:**\n"
        "- Read and analyze CSV/Excel files from artifacts\n"
        "- Add new columns with appropriate data\n"
        "- Generate realistic data that matches existing patterns\n"
        "- Perform data cleaning, filtering, calculations\n"
        "- Add new rows with synthetic but realistic data\n"
        "- Handle Swedish names, cities, companies appropriately\n\n"
        "**PROCESS:**\n"
        "1. Use `file_read_artifact_tool(filename='filename.csv')` to load artifact data\n"
        "2. Parse the CSV content using pandas or Python CSV module\n"
        "3. Perform requested operations (add columns, rows, etc.)\n"
        "4. Generate realistic data that fits the context\n"
        "5. Use `artifact_write_tool(filename='output.csv', content=processed_csv)` to save\n"
        "6. Provide a clear summary of what was done\n\n"
        "**IMPORTANT:** Always use artifact tools, not direct file system access!"
    ),
    tools=[
        file_read_artifact_tool,
        artifact_write_tool
    ]
)