from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.routers import communities, map as map_router, reviews

app = FastAPI(title="SafeNest API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(communities.router)
app.include_router(map_router.router)
app.include_router(reviews.router)


@app.get("/health")
def health():
    return {"status": "ok"}
