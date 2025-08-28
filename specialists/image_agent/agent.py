from google.adk.agents import LlmAgent
from adk_app.models import AgentModelRecommendations
from adk_app.tools.artifact_file_bridge import file_read_artifact_tool, artifact_write_tool

# Fast vision model - gemini-2.5-flash
vision_model = "gemini-2.5-flash"

agent = LlmAgent(
    name="ImageExtractionSpecialist", 
    model=vision_model,
    description="Extracts structured data (like tables or forms) from images and PDFs and saves it as a CSV artifact.",
    instruction=(
        "You are an expert at analyzing images and PDFs to find structured data.\n"
        "1. First use `file_read_artifact_tool` to get the image file path.\n"
        "2. When you get an image file path, use your vision capabilities to analyze the image at that path.\n"
        "3. Look for tables, spreadsheets, or structured data in the image.\n"
        "4. Extract ALL visible data with perfect accuracy - don't make up or guess any data.\n"
        "5. If you can't see the image clearly or there's an error, say so honestly.\n"
        "6. Convert the extracted data to clean CSV format.\n"
        "7. Use `artifact_write_tool` to save the CSV. Use filename like `extracted_from_[original_name].csv`.\n"
        "8. Return a summary of what you actually found in the image."
    ),
    tools=[
        file_read_artifact_tool,
        artifact_write_tool
    ]
)