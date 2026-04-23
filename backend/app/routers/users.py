from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.deps import get_current_user
from app.schemas import UserPublic, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserPublic)
def me(current: models.User = Depends(get_current_user)):
    return UserPublic.model_validate(current)


@router.patch("/me", response_model=UserPublic)
def update_me(
    body: UserUpdate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    if body.name is not None:
        current.name = body.name.strip()
    if body.birthdate is not None:
        current.birthdate = body.birthdate
    if body.avatar_url is not None:
        current.avatar_url = body.avatar_url
    db.add(current)
    db.commit()
    db.refresh(current)
    return UserPublic.model_validate(current)
