---
name: api-guide
description: Generate API usage guide with realistic JSON request/response examples from api/swagger.yaml.
---

# Generate API Guide

Generate a thorough, developer-friendly API usage guide in English for a CM-Beetle REST endpoint using `api/swagger.yaml`.

1. **Identify Target API Path**:
   - Extract the target API path (e.g., `/migration/ns/{nsId}/mci`) from `{{api_path}}` or the user's request.

2. **Read OpenAPI/Swagger Specification**:
   - Read `api/swagger.yaml` and locate the target path section.
   - Identify request and response schema references (e.g., `controller.MigrateInfraRequest`).
   - Recursively resolve nested `$ref` definitions (at least 3 to 4 levels deep, e.g., `cloudmodel.MciReq` -> `cloudmodel.CreateSubGroupReq`) to capture all required and optional fields.

3. **Generate Guide**:
   - **Overview**: Summarize what the endpoint does, its purpose, and key features.
   - **Request Example (JSON)**: Provide a realistic, detailed JSON request payload with meaningful values.
   - **Response Example (JSON)**: Provide a realistic JSON response payload.
   - **Notes**: Document prerequisites, resource creation order, error handling behaviors, and best practices.

4. **Output Format**:

   ```markdown
   ## API Guide: <api_path>

   ### Overview
   (Detailed description with key features)

   ### Request Example (JSON)
   ```json
   ...
   ```

   ### Response Example (JSON)
   ```json
   ...
   ```

   ### Notes
   1. **[Topic]**: (Important information)
   ```
