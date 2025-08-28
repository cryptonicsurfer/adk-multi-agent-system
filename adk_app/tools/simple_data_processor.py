#!/usr/bin/env python3
"""
Simple data processing tool that works with artifacts correctly
"""

from google.adk.tools import FunctionTool
from google.adk.tools.tool_context import ToolContext
from google.genai import types
import pandas as pd
from pathlib import Path
import re

async def process_csv_data(tool_context: ToolContext, request: str) -> str:
    """
    Process CSV data with proper artifact support
    
    Args:
        tool_context: ToolContext for artifact operations
        request: User request describing what to do
    
    Returns:
        Status message about processing result
    """
    try:
        print("🔧 Starting CSV processing...")  # Progress feedback
        print(f"🔍 Request: {request}")
        print(f"🔧 ToolContext type: {type(tool_context)}")
        
        # List available artifacts with detailed error handling
        print("📁 Looking for artifacts...")
        try:
            artifacts = await tool_context.list_artifacts()
            print(f"📋 Found {len(artifacts)} artifacts: {artifacts}")
        except Exception as list_error:
            print(f"❌ Error listing artifacts: {list_error}")
            import traceback
            print(f"📋 Traceback: {traceback.format_exc()}")
            return f"❌ Failed to list artifacts: {str(list_error)}"
        
        # Check if user mentioned specific file name
        print("🔍 Parsing request for file names...")
        file_mention = re.search(r'([a-zA-Z0-9_-]+\.csv)', request)
        specific_file = file_mention.group(1) if file_mention else None
        print(f"🔍 Specific file mentioned: {specific_file}")
        
        csv_content = None
        source_info = ""
        
        # Try to find CSV - first check artifacts, then workspace
        if artifacts:
            print(f"🔍 Found {len(artifacts)} artifacts, searching for CSV...")
            csv_artifact_key = None
            for artifact_key in artifacts:
                print(f"🔍 Checking artifact: {artifact_key}")
                if artifact_key.lower().endswith('.csv') or 'csv' in artifact_key.lower():
                    csv_artifact_key = artifact_key
                    print(f"✅ Found CSV artifact: {csv_artifact_key}")
                    break
                    
            if csv_artifact_key:
                print(f"📥 Loading CSV artifact: {csv_artifact_key}")
                print(f"📥 About to call tool_context.load_artifact...")
                
                try:
                    print(f"📥 Calling load_artifact with filename: {csv_artifact_key}")
                    
                    # Add timeout to prevent hanging
                    import asyncio
                    artifact_part = await asyncio.wait_for(
                        tool_context.load_artifact(filename=csv_artifact_key),
                        timeout=10.0  # 10 second timeout
                    )
                    print(f"📥 load_artifact returned! Type: {type(artifact_part)}")
                    print(f"📥 Has inline_data: {hasattr(artifact_part, 'inline_data') if artifact_part else 'None'}")
                    
                    if artifact_part and artifact_part.inline_data:
                        print(f"📥 artifact_part.inline_data exists, decoding...")
                        csv_content = artifact_part.inline_data.data.decode('utf-8')
                        source_info = f"artifact: {csv_artifact_key}"
                        print(f"✅ CSV content loaded, length: {len(csv_content)}")
                    else:
                        print(f"❌ No inline_data in artifact: {artifact_part}")
                        print(f"❌ artifact_part is None: {artifact_part is None}")
                        if artifact_part:
                            print(f"❌ artifact_part attributes: {dir(artifact_part)}")
                        
                except asyncio.TimeoutError:
                    print(f"⏰ Timeout loading artifact after 10 seconds: {csv_artifact_key}")
                    return f"⏰ Timeout loading artifact: {csv_artifact_key}. The artifact system may be overloaded."
                except Exception as load_error:
                    print(f"❌ Error loading artifact: {load_error}")
                    print(f"❌ Error type: {type(load_error)}")
                    import traceback
                    print(f"📋 Load traceback: {traceback.format_exc()}")
                    return f"❌ Failed to load artifact: {str(load_error)}"
        
        # If no artifact found, try workspace files  
        if not csv_content and specific_file:
            workspace_path = Path('workspace') / specific_file
            if workspace_path.exists():
                print(f"📁 Reading from workspace: {specific_file}")
                csv_content = workspace_path.read_text(encoding='utf-8')
                source_info = f"workspace: {specific_file}"
        
        if not csv_content:
            available = f"Artifacts: {', '.join(artifacts) if artifacts else 'none'}"
            workspace_files = list(Path('workspace').glob('*.csv')) if Path('workspace').exists() else []
            available += f" | Workspace: {', '.join([f.name for f in workspace_files]) if workspace_files else 'none'}"
            return f"❌ No CSV data found. {available}"
        
        print(f"✅ Found CSV data from {source_info}")
        
        # Parse with pandas
        print("📊 Parsing CSV with pandas...")
        try:
            from io import StringIO
            df = pd.read_csv(StringIO(csv_content))
            
            original_rows = len(df)
            original_cols = len(df.columns)
            print(f"📊 DataFrame loaded: {original_rows} rows, {original_cols} columns")
            print(f"📊 Columns: {list(df.columns)}")
            
        except Exception as pandas_error:
            print(f"❌ Error parsing CSV with pandas: {pandas_error}")
            import traceback
            print(f"📋 Pandas traceback: {traceback.format_exc()}")
            return f"❌ Failed to parse CSV: {str(pandas_error)}"
        
        # Parse request to understand what to do
        print("🔍 Analyzing request for operations...")
        add_columns = bool(re.search(r'(lägg till|add).*(kolumn|column)', request, re.IGNORECASE))
        add_rows = bool(re.search(r'(lägg till|add).*(rad|row)', request, re.IGNORECASE))
        print(f"🔍 Operations: add_columns={add_columns}, add_rows={add_rows}")
        
        # Extract output filename if specified - improved regex to catch various patterns
        output_patterns = [
            r'["\']([\w\-_.]+\.csv)["\']',  # "filename.csv"
            r'spara.*?["\']([\w\-_.]+\.csv)["\']',  # spara som "filename.csv"
            r'döp.*?["\']([\w\-_.]+\.csv)["\']',  # döp den till "filename.csv"
            r'save.*?as.*?["\']([\w\-_.]+\.csv)["\']',  # save as "filename.csv"
            r'name.*?it.*?["\']([\w\-_.]+\.csv)["\']',  # name it "filename.csv"
            r'(\w+_\w+\.csv)',  # pattern like updated_csv.csv without quotes
            r'(\w+\.csv)(?=\s|$)'  # standalone csv filenames
        ]
        
        output_filename = "processed_data.csv"  # default
        for pattern in output_patterns:
            match = re.search(pattern, request, re.IGNORECASE)
            if match:
                output_filename = match.group(1)
                print(f"🎯 Found filename pattern: {pattern} -> {output_filename}")
                break
        print(f"💾 Output filename: {output_filename}")
        
        changes = []
        
        # Add columns if requested
        if add_columns:
            print("➕ Adding new columns...")
            if 'email' not in df.columns:
                df['email'] = df.iloc[:, 0].astype(str).str.lower() + '@example.se'
                changes.append("Added 'email' column")
            
            if 'profession' not in df.columns:
                professions = ['Developer', 'Manager', 'Analyst', 'Designer', 'Engineer', 
                             'Consultant', 'Teacher', 'Sales', 'Marketing', 'Support']
                df['profession'] = [professions[i % len(professions)] for i in range(len(df))]
                changes.append("Added 'profession' column")
        
        # Add rows if requested
        if add_rows:
            print("📊 Adding new rows with Swedish data...")
            # Detect Swedish context
            swedish_names = ['Astrid', 'Nils', 'Ingrid', 'Lars', 'Maja', 'Olof']
            swedish_cities = ['Umeå', 'Karlskrona', 'Växjö', 'Sundsvall', 'Falun', 'Visby']
            
            new_rows_data = []
            for i in range(2):  # Add 2 rows
                new_row = {}
                # Copy structure from existing data
                for col in df.columns:
                    if col.lower() in ['name', 'namn']:
                        new_row[col] = swedish_names[i % len(swedish_names)]
                    elif col.lower() in ['age', 'ålder']:
                        new_row[col] = 25 + (i * 5)
                    elif col.lower() in ['city', 'stad']:
                        new_row[col] = swedish_cities[i % len(swedish_cities)]
                    elif col.lower() == 'email':
                        new_row[col] = f"{swedish_names[i % len(swedish_names)].lower()}@example.se"
                    elif col.lower() == 'profession':
                        new_row[col] = ['Researcher', 'Architect'][i % 2]
                    else:
                        new_row[col] = f"new_value_{i+1}"
                
                new_rows_data.append(new_row)
            
            new_df = pd.DataFrame(new_rows_data)
            df = pd.concat([df, new_df], ignore_index=True)
            changes.append(f"Added {len(new_rows_data)} new rows")
        
        # Convert back to CSV
        print("💾 Converting DataFrame back to CSV...")
        try:
            processed_csv = df.to_csv(index=False)
            print(f"💾 CSV generated, length: {len(processed_csv)}")
        except Exception as csv_error:
            print(f"❌ Error converting to CSV: {csv_error}")
            import traceback
            print(f"📋 CSV traceback: {traceback.format_exc()}")
            return f"❌ Failed to convert to CSV: {str(csv_error)}"
        
        # Save as new artifact
        print(f"💾 Saving processed data as: {output_filename}")
        try:
            processed_part = types.Part.from_bytes(
                data=processed_csv.encode('utf-8'), 
                mime_type="text/csv"
            )
            print(f"💾 Created Part for saving, type: {type(processed_part)}")
            
            await tool_context.save_artifact(
                filename=output_filename, 
                artifact=processed_part
            )
            print("✅ Artifact saved successfully!")
            
        except Exception as save_error:
            print(f"❌ Error saving artifact: {save_error}")
            import traceback
            print(f"📋 Save traceback: {traceback.format_exc()}")
            return f"❌ Failed to save artifact: {str(save_error)}"
        
        # Create summary
        result = f"✅ **CSV Processing Complete!**\n\n"
        result += f"📁 **Input:** {source_info}\n"
        result += f"📁 **Output:** {output_filename}\n\n"
        result += f"📊 **Changes:**\n"
        result += f"- Rows: {original_rows} → {len(df)} (+{len(df) - original_rows})\n"
        result += f"- Columns: {original_cols} → {len(df.columns)} (+{len(df.columns) - original_cols})\n\n"
        
        if changes:
            result += f"🔧 **Operations:**\n"
            for change in changes:
                result += f"- {change}\n"
        
        result += f"\n💾 **File saved as downloadable artifact:** `{output_filename}`"
        
        return result
        
    except Exception as e:
        import traceback
        error_detail = traceback.format_exc()
        return f"❌ **Error processing CSV:** {str(e)}\n\n**Details:**\n```\n{error_detail}\n```"

# Create the tool
simple_data_processor_tool = FunctionTool(func=process_csv_data)