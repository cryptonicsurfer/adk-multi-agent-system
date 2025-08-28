#!/usr/bin/env python
"""Custom FastAPI server with enhanced SSE streaming for tool execution feedback."""

import json
import asyncio
import logging
import io
from datetime import datetime
from typing import Optional, AsyncIterator, Dict, Any
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from google.genai import types

# Import ADK components
from google.adk.cli.adk_web_server import AdkWebServer
from google.adk.cli.utils.agent_loader import AgentLoader
from google.adk.cli.utils import envs
from google.adk.sessions.in_memory_session_service import InMemorySessionService
from google.adk.artifacts.in_memory_artifact_service import InMemoryArtifactService
from google.adk.auth.credential_service.in_memory_credential_service import InMemoryCredentialService
from google.adk.memory.in_memory_memory_service import InMemoryMemoryService
from google.adk.evaluation.local_eval_sets_manager import LocalEvalSetsManager
from google.adk.evaluation.local_eval_set_results_manager import LocalEvalSetResultsManager
from google.adk.runners import Runner
from google.adk.agents.run_config import RunConfig, StreamingMode
from google.adk.utils.context_utils import Aclosing

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Request models
class NewMessage(BaseModel):
    parts: list[dict]
    role: str

class RunAgentRequest(BaseModel):
    app_name: str
    user_id: str
    session_id: str
    new_message: NewMessage
    streaming: bool = True

class SessionRequest(BaseModel):
    app_name: str
    user_id: str


class EnhancedAdkWebServer(AdkWebServer):
    """Extended ADK Web Server with better SSE streaming for tool execution events."""
    
    async def get_runner_with_artifacts(self, app_name: str) -> Runner:
        """Get runner with artifact service properly configured"""
        # Get agent from loader (sync method, not async)
        agent = self.agent_loader.load_agent(app_name)
        
        # Create runner with all services including artifact_service
        runner = Runner(
            agent=agent,
            app_name=app_name,
            session_service=self.session_service,
            artifact_service=self.artifact_service,  # This is the key fix!
            memory_service=self.memory_service,
            credential_service=self.credential_service
        )
        
        return runner
    
    async def stream_with_tool_feedback(
        self, 
        runner: Runner,
        user_id: str,
        session_id: str,
        new_message: types.Content,
        streaming: bool = True
    ) -> AsyncIterator[str]:
        """Enhanced streaming that includes tool execution events."""
        
        # Track active tool executions
        active_tools = {}
        invocation_counter = 0
        
        try:
            # Configure streaming mode and artifact saving
            stream_mode = StreamingMode.SSE if streaming else StreamingMode.NONE
            run_config = RunConfig(
                streaming_mode=stream_mode,
                save_input_blobs_as_artifacts=True  # This is the key fix!
            )
            
            # Run the agent with streaming
            async with Aclosing(
                runner.run_async(
                    user_id=user_id,
                    session_id=session_id,
                    new_message=new_message,
                    run_config=run_config,  # Use the config with artifact saving
                )
            ) as stream:
                async for event in stream:
                    invocation_counter += 1
                    invocation_id = f"{session_id}_{invocation_counter}"
                    
                    # Check if event contains function calls
                    if hasattr(event, 'content') and event.content:
                        parts = event.content.parts if hasattr(event.content, 'parts') else []
                        
                        # Detect function calls (tool executions starting)
                        for part in parts:
                            # Check both ADK format (functionCall) and Google AI format (function_call)
                            function_call = getattr(part, 'functionCall', None) or getattr(part, 'function_call', None)
                            if function_call:
                                tool_name = function_call.name if hasattr(function_call, 'name') else "unknown"
                                tool_args = function_call.args if hasattr(function_call, 'args') else {}
                                
                                # Send tool execution start event
                                tool_event = {
                                    "type": "tool_execution_start",
                                    "invocationId": invocation_id,
                                    "tool": {
                                        "name": tool_name,
                                        "args": tool_args,
                                        "timestamp": datetime.now().isoformat()
                                    },
                                    "agent": event.author if hasattr(event, 'author') else "unknown"
                                }
                                
                                active_tools[tool_name] = invocation_id
                                logger.info(f"Tool execution started: {tool_name}")
                                tool_data = f"data: {json.dumps(tool_event)}\n\n"
                                yield tool_data
                            
                            # Detect function responses (tool executions completing)
                            if hasattr(part, 'function_response') and part.function_response:
                                function_response = part.function_response
                                tool_name = function_response.name if hasattr(function_response, 'name') else "unknown"
                                result = function_response.response if hasattr(function_response, 'response') else {}
                                
                                # Send tool execution complete event
                                tool_event = {
                                    "type": "tool_execution_complete",
                                    "invocationId": active_tools.get(tool_name, invocation_id),
                                    "tool": {
                                        "name": tool_name,
                                        "result": result,
                                        "timestamp": datetime.now().isoformat()
                                    },
                                    "agent": event.author if hasattr(event, 'author') else "unknown"
                                }
                                
                                if tool_name in active_tools:
                                    del active_tools[tool_name]
                                
                                logger.info(f"Tool execution completed: {tool_name}")
                                tool_data = f"data: {json.dumps(tool_event)}\n\n"
                                yield tool_data
                    
                    # Send the original event in ADK format (exactly like ADK does it)
                    try:
                        if hasattr(event, 'model_dump_json'):
                            # Use ADK's native serialization method
                            sse_event = event.model_dump_json(exclude_none=True, by_alias=True)
                            yield f"data: {sse_event}\n\n"
                        else:
                            # Fallback for non-pydantic objects
                            event_data = {
                                "invocationId": invocation_id,
                                "content": str(event),
                                "timestamp": datetime.now().isoformat()
                            }
                            yield f"data: {json.dumps(event_data)}\n\n"
                        
                    except Exception as e:
                        logger.warning(f"Could not serialize event: {e}")
                        # Send minimal safe event
                        safe_event = {
                            "invocationId": invocation_id,
                            "error": f"Serialization failed: {str(e)}",
                            "timestamp": datetime.now().isoformat()
                        }
                        yield f"data: {json.dumps(safe_event)}\n\n"
                
        except Exception as e:
            logger.error(f"Error in enhanced streaming: {str(e)}")
            error_event = {
                "type": "error",
                "error": str(e),
                "timestamp": datetime.now().isoformat()
            }
            error_data = f"data: {json.dumps(error_event)}\n\n"
            yield error_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifecycle."""
    logger.info("Starting Enhanced ADK Server...")
    yield
    logger.info("Shutting down Enhanced ADK Server...")


# Create FastAPI app
app = FastAPI(title="Enhanced ADK Server", lifespan=lifespan)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize services
agents_dir = "."
credential_service = InMemoryCredentialService()
session_service = InMemorySessionService()
artifact_service = InMemoryArtifactService()
memory_service = InMemoryMemoryService()
eval_sets_manager = LocalEvalSetsManager(agents_dir=agents_dir)
eval_set_results_manager = LocalEvalSetResultsManager(agents_dir=agents_dir)
agent_loader = AgentLoader(agents_dir=agents_dir)

# Create enhanced server
server = EnhancedAdkWebServer(
    agent_loader=agent_loader,
    session_service=session_service,
    memory_service=memory_service,
    artifact_service=artifact_service,
    credential_service=credential_service,
    eval_sets_manager=eval_sets_manager,
    eval_set_results_manager=eval_set_results_manager,
    agents_dir=agents_dir,
)


@app.get("/")
@app.head("/")
async def root():
    """Health check endpoint."""
    return {"status": "ok", "message": "Enhanced ADK Server is running"}


@app.post("/apps/{app_name}/users/{user_id}/sessions")
async def create_session(app_name: str, user_id: str):
    """Create a new session."""
    try:
        session = await server.session_service.create_session(
            app_name=app_name,
            user_id=user_id
        )
        logger.info(f"New session created: {session.id}")
        return {"id": session.id}
    except Exception as e:
        logger.error(f"Failed to create session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/run_sse")
async def run_agent_sse(req: RunAgentRequest) -> StreamingResponse:
    """Enhanced SSE endpoint with tool execution feedback."""
    try:
        # Get session
        session = await server.session_service.get_session(
            app_name=req.app_name,
            user_id=req.user_id,
            session_id=req.session_id
        )
        
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        
        # Convert message to ADK format
        new_message = types.Content(
            parts=[types.Part(text=part.get("text", "")) for part in req.new_message.parts],
            role=req.new_message.role
        )
        
        # Get runner for the app with artifact support
        runner = await server.get_runner_with_artifacts(req.app_name)
        
        # Stream with enhanced tool feedback
        return StreamingResponse(
            server.stream_with_tool_feedback(
                runner=runner,
                user_id=req.user_id,
                session_id=req.session_id,
                new_message=new_message,
                streaming=req.streaming
            ),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type",
            }
        )
        
    except Exception as e:
        logger.error(f"Failed in run_sse: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/sessions/{session_id}/state")
async def get_session_state(session_id: str) -> Dict:
    """Get the current state for a session."""
    try:
        # Get session from all possible app/user combinations
        # Try with the default app_name and user_id first
        session = await server.session_service.get_session(
            app_name="adk_app",
            user_id="user", 
            session_id=session_id
        )
        
        if session and hasattr(session, 'state'):
            # Convert state to dict if needed
            state_dict = session.state if isinstance(session.state, dict) else {}
            return state_dict
        
        return {}
    except Exception as e:
        logger.error(f"Failed to get session state: {e}")
        return {}

@app.get("/sessions/{session_id}/artifacts")
async def get_session_artifacts(session_id: str) -> Dict:
    """Get the list of artifacts for a session."""
    try:
        # Get artifacts from artifact service if available
        artifacts_list = []
        
        # Check if server has artifact service and list_artifact_keys method
        if hasattr(server, 'artifact_service') and hasattr(server.artifact_service, 'list_artifact_keys'):
            try:
                # List artifacts for the session
                artifact_keys = await server.artifact_service.list_artifact_keys(
                    app_name="adk_app",
                    user_id="user",
                    session_id=session_id
                )
            except Exception as e:
                print(f"Failed to list artifacts: {e}")
                artifact_keys = []
        else:
            # InMemoryArtifactService doesn't support list_artifacts
            artifact_keys = []
            
        for key in artifact_keys:
                # Get artifact metadata
                artifact_info = {
                    "key": key,
                    "mime_type": "application/octet-stream",  # Default
                    "size": None,
                    "timestamp": None
                }
                
                # Try to get more info about the artifact
                try:
                    artifact = await server.artifact_service.load_artifact(
                        app_name="adk_app",
                        user_id="user", 
                        session_id=session_id,
                        filename=key
                    )
                    
                    if artifact:
                        # Extract metadata if available
                        if hasattr(artifact, 'mime_type'):
                            artifact_info["mime_type"] = artifact.mime_type
                        if hasattr(artifact, 'size'):
                            artifact_info["size"] = artifact.size
                        if hasattr(artifact, 'timestamp'):
                            artifact_info["timestamp"] = artifact.timestamp
                except:
                    pass
                    
                artifacts_list.append(artifact_info)
        
        return {"artifacts": artifacts_list}
        
    except Exception as e:
        logger.error(f"Failed to get session artifacts: {e}")
        return {"artifacts": []}

@app.get("/artifacts/{session_id}/{artifact_key}")
async def download_artifact(session_id: str, artifact_key: str):
    """Download a specific artifact."""
    try:
        if not hasattr(server, 'artifact_service'):
            raise HTTPException(status_code=404, detail="Artifact service not available")
            
        artifact = await server.artifact_service.load_artifact(
            app_name="adk_app",
            user_id="user",
            session_id=session_id,
            filename=artifact_key  # artifact_key is actually the filename
        )
        
        if not artifact:
            raise HTTPException(status_code=404, detail="Artifact not found")
            
        # Return the artifact data from inline_data
        if artifact.inline_data:
            content = artifact.inline_data.data
            mime_type = artifact.inline_data.mime_type
        else:
            content = b''
            mime_type = 'application/octet-stream'
        
        return StreamingResponse(
            io.BytesIO(content),
            media_type=mime_type,
            headers={"Content-Disposition": f"attachment; filename={artifact_key}"}
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to download artifact: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# File browser endpoint - lists files from allowed directories
@app.get("/api/files/{session_id}")
async def get_files_list(session_id: str):
    """
    List files from workspace and temp_artifacts directories.
    Security: Only shows files from allowed directories.
    """
    try:
        from pathlib import Path
        
        # Define allowed directories (security restriction)
        # Use current working directory as base
        base_dir = Path.cwd()
        workspace_dir = base_dir / "workspace"
        temp_artifacts_dir = base_dir / "temp_artifacts"
        
        result = {
            "workspace_files": [],
            "temp_artifacts_files": [],
            "artifacts": []
        }
        
        # Debug logging
        logger.info(f"Looking for files in workspace: {workspace_dir}")
        logger.info(f"Looking for files in temp_artifacts: {temp_artifacts_dir}")
        
        # List workspace files
        if workspace_dir.exists():
            logger.info(f"Workspace dir exists: {workspace_dir}")
            for file in workspace_dir.glob("*"):
                if file.is_file():
                    logger.info(f"Found workspace file: {file.name}")
                    result["workspace_files"].append({
                        "name": file.name,
                        "path": str(file),
                        "size": file.stat().st_size,
                        "type": file.suffix[1:] if file.suffix else "file"
                    })
        else:
            logger.warning(f"Workspace dir does not exist: {workspace_dir}")
        
        # List temp_artifacts files
        if temp_artifacts_dir.exists():
            logger.info(f"Temp artifacts dir exists: {temp_artifacts_dir}")
            for file in temp_artifacts_dir.glob("*"):
                if file.is_file():
                    logger.info(f"Found temp artifact: {file.name}")
                    result["temp_artifacts_files"].append({
                        "name": file.name,
                        "path": str(file),
                        "size": file.stat().st_size,
                        "type": file.suffix[1:] if file.suffix else "file"
                    })
        else:
            logger.warning(f"Temp artifacts dir does not exist: {temp_artifacts_dir}")
        
        # List artifacts from session
        try:
            session = SESSION_MANAGER.get_session(app_id="adk_app", user_id="user", session_id=session_id)
            if session and hasattr(session, 'runner'):
                runner = session.runner
                if hasattr(runner, '_artifact_service'):
                    artifacts = await runner._artifact_service.list_artifacts(
                        app_id="adk_app",
                        user_id="user", 
                        session_id=session_id
                    )
                    result["artifacts"] = [{"name": key, "type": "artifact"} for key in artifacts]
        except:
            pass  # If no artifacts, just return empty list
        
        return result
        
    except Exception as e:
        logger.error(f"Failed to list files: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# Chat endpoint with image support - uses Gemini for vision
@app.post("/chat")
async def chat_endpoint(
    message: str = Form(...),
    session_id: str = Form(""),
    user_id: str = Form("user"),
    streaming: bool = Form(True),
    app_name: str = Form("adk_app"),
    image_data: Optional[str] = Form(None),
    image_type: Optional[str] = Form(None)
):
    """Chat endpoint with optional image support using Gemini vision."""
    try:
        # Create session if not provided
        if not session_id:
            import uuid
            session_id = str(uuid.uuid4())
        
        # If we have a file (image/csv/excel), save it as artifact first
        if image_data and image_type:
            import base64
            import tempfile
            import os
            
            # Decode and save file as artifact
            file_bytes = base64.b64decode(image_data)
            
            # Create temp file
            with tempfile.NamedTemporaryFile(delete=False, suffix=f".{image_type.split('/')[-1]}") as temp_file:
                temp_file.write(file_bytes)
                temp_file_path = temp_file.name
            
            # Save as artifact
            artifact_service = server.artifact_service
            filename = f"uploaded_file_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
            
            # Create artifact Part
            from google.genai import types
            artifact_part = types.Part.from_bytes(data=file_bytes, mime_type=image_type)
            
            # Save using the correct method signature
            version = await artifact_service.save_artifact(
                app_name="adk_app",
                user_id="user", 
                session_id=session_id,
                filename=filename,
                artifact=artifact_part
            )
            
            # Use enhanced message with artifact reference - let ADK handle it
            message = f"{message}\n\nUploaded file saved as artifact: {filename} (version {version})"
            
            # Clean up temp file
            os.unlink(temp_file_path)
        
        # Always use ADK workflow (with or without uploaded files)
        parts = [types.Part(text=message)]
        
        # Create message
        new_message = types.Content(
            role="user",
            parts=parts
        )
        
        # Get runner with artifact support
        runner = await server.get_runner_with_artifacts(app_name)
        
        # Stream with tool feedback
        return StreamingResponse(
            server.stream_with_tool_feedback(
                runner=runner,
                user_id=user_id,
                session_id=session_id,
                new_message=new_message,
                streaming=streaming
            ),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "*",
                }
            )
        
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/upload")
async def upload_file(
    file: UploadFile = File(...),
    user_intent: str = Form("enrich contact data"),
    session_id: Optional[str] = Form(None)
):
    """Handle file upload and process through Coordinator agent."""
    try:
        # Use provided session or create new one
        if not session_id:
            session = await server.session_service.create_session(
                app_name="adk_app",
                user_id="user"
            )
            session_id = session.id
            logger.info(f"Created new session for upload: {session_id}")
        else:
            # Verify the session exists, if not create a new one
            try:
                existing_session = await server.session_service.get_session(
                    app_name="adk_app",
                    user_id="user", 
                    session_id=session_id
                )
                if existing_session:
                    logger.info(f"Using existing session for upload: {session_id}")
                else:
                    logger.warning(f"Session {session_id} not found, creating new one")
                    session = await server.session_service.create_session(
                        app_name="adk_app",
                        user_id="user"
                    )
                    session_id = session.id
                    logger.info(f"Created replacement session: {session_id}")
            except Exception as e:
                logger.warning(f"Error checking session {session_id}: {e}")
                session = await server.session_service.create_session(
                    app_name="adk_app", 
                    user_id="user"
                )
                session_id = session.id
                logger.info(f"Created fallback session: {session_id}")
        
        # Save uploaded file temporarily
        import tempfile
        import os
        from pathlib import Path
        
        # Create uploads directory
        upload_dir = Path("workspace/uploads")
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        # Save file with unique name
        file_extension = Path(file.filename).suffix
        temp_filename = f"{session_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{file.filename}"
        file_path = upload_dir / temp_filename
        
        # Write file content
        content = await file.read()
        with open(file_path, "wb") as f:
            f.write(content)
        
        # Prepare message for Coordinator
        message_parts = []
        
        # Add text instructions
        message_text = f"""I've uploaded a file that I need help processing:

File: {file.filename}
File Type: {file.content_type}
My request: {user_intent}

Please analyze this file and help me {user_intent}. If it's a CSV/Excel file, I'd like you to process the data and add the requested information. If it's an image, please extract and analyze the content."""
        message_parts.append(types.Part(text=message_text))
        
        # Add file as Part for different types to enable artifact creation
        if file.content_type and file.content_type.startswith('image/'):
            # Image files for Gemini vision
            message_parts.append(types.Part.from_bytes(
                data=content,
                mime_type=file.content_type
            ))
        elif file.content_type in ['text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] or file.filename.endswith(('.csv', '.xlsx', '.xls')):
            # CSV/Excel files for artifact creation
            message_parts.append(types.Part.from_bytes(
                data=content,
                mime_type='text/csv' if file.filename.endswith('.csv') else file.content_type or 'application/octet-stream'
            ))
        
        # Create message for agent with text and optional image
        new_message = types.Content(
            role="user",
            parts=message_parts
        )
        
        # Get runner and process through Coordinator with artifact support
        runner = await server.get_runner_with_artifacts("adk_app")
        
        # Process file immediately (not in background for now)
        try:
            logger.info(f"Starting agent processing for session {session_id}")
            async with Aclosing(
                runner.run_async(
                    user_id="user",
                    session_id=session_id,
                    new_message=new_message,
                    run_config=RunConfig(
                        streaming_mode=StreamingMode.NONE,
                        save_input_blobs_as_artifacts=True  # Also for upload endpoint
                    )
                )
            ) as stream:
                async for event in stream:
                    # Process events
                    logger.info(f"Processing event: {event}")
            logger.info(f"Completed agent processing for session {session_id}")
        except Exception as e:
            logger.error(f"File processing error: {e}")
            raise HTTPException(status_code=500, detail=f"Processing failed: {e}")
        
        return JSONResponse({
            "status": "processing",
            "session_id": session_id,
            "file_path": str(file_path),
            "message": f"File uploaded successfully. Processing {file.filename} for: {user_intent}"
        })
        
    except Exception as e:
        logger.error(f"Upload error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/job/{session_id}/status")
async def get_job_status(session_id: str):
    """Check status of a file processing job."""
    try:
        # Check if output file exists
        from pathlib import Path
        completed_dir = Path("workspace/completed_work")
        
        # Look for files with this session_id
        output_files = list(completed_dir.glob(f"*{session_id}*"))
        
        if output_files:
            return JSONResponse({
                "status": "completed",
                "output_files": [str(f) for f in output_files],
                "download_url": f"/api/download/{output_files[0].name}"
            })
        
        # Check if still processing (would need proper job queue)
        return JSONResponse({
            "status": "processing",
            "message": "File is still being processed"
        })
        
    except Exception as e:
        logger.error(f"Status check error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/download/{filename}")
async def download_result(filename: str):
    """Download processed file from completed_work folder."""
    try:
        from pathlib import Path
        file_path = Path("workspace/completed_work") / filename
        
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="File not found")
        
        # Read file
        with open(file_path, "rb") as f:
            content = f.read()
        
        # Determine mime type
        if filename.endswith('.csv'):
            mime_type = "text/csv"
        elif filename.endswith('.xlsx'):
            mime_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            mime_type = "application/octet-stream"
        
        return StreamingResponse(
            io.BytesIO(content),
            media_type=mime_type,
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Download error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)