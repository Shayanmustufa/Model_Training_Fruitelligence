# Camera-upload prototype

The sibling `client` (Vite/React) and `server` (Express/multer) folders are an
earlier phone/webcam capture and image-upload experiment. The Express server's
downstream image-processing function is a placeholder; this is not the shared
FastAPI model service.

Sources, original README files, installed dependencies, and existing uploads are
preserved. Original setup prompts are in
[the tooling documents](../../../docs/tooling/prompts/01-SETUP.md).
The active applications are root `frontend` and `frontend-local`, both using
root `backend`. Nothing in this prototype is required by those applications.
