"""
Debug tools for testing artifact system
"""

from google.adk.tools import FunctionTool
from google.adk.tools.tool_context import ToolContext
from pathlib import Path
from google.genai import types
from typing import Optional


async def debug_list_artifacts(tool_context: ToolContext) -> str:
    """
    Simple tool to list all artifacts in the current session.
    """
    try:
        # List all artifacts using ToolContext
        artifact_keys = await tool_context.list_artifacts()
        
        if not artifact_keys:
            return "📁 No artifacts found in current session."
        
        result = "📁 **Artifacts in session:**\n\n"
        for i, key in enumerate(artifact_keys, 1):
            result += f"{i}. `{key}`\n"
        
        result += f"\n**Total:** {len(artifact_keys)} artifacts"
        return result
        
    except Exception as e:
        return f"❌ Error listing artifacts: {str(e)}\n\nError type: {type(e).__name__}"


async def upload_file_to_artifact(tool_context: ToolContext, file_path: str, artifact_name: Optional[str] = None) -> str:
    """
    Upload a file from local filesystem to artifacts.
    
    Args:
        file_path: Path to the file to upload
        artifact_name: Name for the artifact (defaults to filename)
    """
    try:
        path = Path(file_path)
        
        # Check if file exists
        if not path.exists():
            return f"❌ File not found: {file_path}"
        
        # Read file content
        with open(path, 'rb') as f:
            content = f.read()
        
        # Determine MIME type
        mime_type = "application/octet-stream"  # default
        suffix = path.suffix.lower()
        if suffix in ['.txt', '.csv', '.json', '.md']:
            mime_type = "text/plain"
        elif suffix in ['.png']:
            mime_type = "image/png"
        elif suffix in ['.jpg', '.jpeg']:
            mime_type = "image/jpeg"
        elif suffix == '.pdf':
            mime_type = "application/pdf"
        
        # Use provided name or default to filename
        artifact_key = artifact_name or path.name
        
        # Create artifact using types.Part.from_bytes
        artifact_part = types.Part.from_bytes(data=content, mime_type=mime_type)
        
        # Save artifact using ToolContext
        await tool_context.save_artifact(filename=artifact_key, artifact=artifact_part)
        
        result = f"✅ **File uploaded to artifacts!**\n\n"
        result += f"📁 **Source:** `{file_path}`\n"
        result += f"🎯 **Artifact name:** `{artifact_key}`\n"
        result += f"📊 **Size:** {len(content)} bytes\n"
        result += f"📋 **MIME type:** {mime_type}\n\n"
        result += f"Use `debug_list_artifacts` to verify it's available."
        
        return result
        
    except Exception as e:
        return f"❌ Error uploading file: {str(e)}\n\nError type: {type(e).__name__}"


async def test_artifact_load(tool_context: ToolContext, artifact_name: str) -> str:
    """
    Test loading an artifact and show its content/info.
    
    Args:
        artifact_name: Name of the artifact to load
    """
    try:
        # Load the artifact
        artifact_part = await tool_context.load_artifact(filename=artifact_name)
        
        if not artifact_part:
            return f"❌ Artifact not found: {artifact_name}"
        
        if not artifact_part.inline_data:
            return f"❌ Artifact has no inline_data: {artifact_name}"
        
        result = f"✅ **Artifact loaded successfully!**\n\n"
        result += f"📁 **Name:** `{artifact_name}`\n"
        result += f"📋 **MIME type:** {artifact_part.inline_data.mime_type}\n"
        result += f"📊 **Size:** {len(artifact_part.inline_data.data)} bytes\n\n"
        
        # Show preview if text
        if artifact_part.inline_data.mime_type.startswith('text/') or artifact_part.inline_data.mime_type == 'application/json':
            try:
                text = artifact_part.inline_data.data.decode('utf-8')
                preview = text[:500] + "..." if len(text) > 500 else text
                result += f"**Preview:**\n```\n{preview}\n```"
            except:
                result += "**Content:** Binary data (cannot preview as text)"
        else:
            result += "**Content:** Binary data"
        
        return result
        
    except Exception as e:
        return f"❌ Error loading artifact: {str(e)}\n\nError type: {type(e).__name__}"


# Create the debug tools
debug_list_artifacts_tool = FunctionTool(func=debug_list_artifacts)
upload_file_to_artifact_tool = FunctionTool(func=upload_file_to_artifact)
test_artifact_load_tool = FunctionTool(func=test_artifact_load)