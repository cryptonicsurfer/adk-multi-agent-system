from typing import Any, Dict, List
from google.genai import types


def content_to_text(content: types.Content | None) -> str:
    if not content:
        return ""
    out: List[str] = []
    for p in content.parts or []:
        if p.text:
            out.append(p.text)
        elif p.inline_data and p.inline_data.data:
            out.append("<binary:{} bytes>".format(len(p.inline_data.data)))
        elif p.file_data and p.file_data.file_uri:
            out.append(f"<file:{p.file_data.file_uri}>")
    return "\n".join(out)


def event_to_dict(evt: Any) -> Dict[str, Any]:
    # Best-effort JSON for SSE/NDJSON
    try:
        content_text = content_to_text(getattr(evt, "content", None))
    except Exception:
        content_text = ""
    try:
        is_final = bool(evt.is_final_response())
    except Exception:
        is_final = False
    return {
        "id": getattr(evt, "id", None),
        "author": getattr(evt, "author", None),
        "branch": getattr(evt, "branch", None),
        "content_text": content_text,
        "is_final": is_final,
    }