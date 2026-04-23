from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.deps import get_current_user
from app.schemas import TagCreate, TagPublic, TagUpdate

router = APIRouter(prefix="/tags", tags=["tags"])


def _tag_belongs(user_id: int, tag: models.Tag) -> bool:
    return tag.user_id == user_id


@router.get("", response_model=list[TagPublic])
def list_tags(
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    tags = db.query(models.Tag).filter(models.Tag.user_id == current.id).order_by(models.Tag.name).all()
    return [TagPublic.model_validate(t) for t in tags]


@router.post("", response_model=TagPublic, status_code=status.HTTP_201_CREATED)
def create_tag(
    body: TagCreate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    name = body.name.strip()
    exists = (
        db.query(models.Tag)
        .filter(models.Tag.user_id == current.id, models.Tag.name.ilike(name))
        .first()
    )
    if exists:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Тег с таким именем уже есть")
    tag = models.Tag(user_id=current.id, name=name, color=body.color)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return TagPublic.model_validate(tag)


@router.patch("/{tag_id}", response_model=TagPublic)
def update_tag(
    tag_id: int,
    body: TagUpdate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    tag = db.query(models.Tag).filter(models.Tag.id == tag_id).first()
    if tag is None or not _tag_belongs(current.id, tag):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Тег не найден")
    if body.name is not None:
        new_name = body.name.strip()
        conflict = (
            db.query(models.Tag)
            .filter(
                models.Tag.user_id == current.id,
                models.Tag.id != tag_id,
                models.Tag.name.ilike(new_name),
            )
            .first()
        )
        if conflict:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Тег с таким именем уже есть")
        tag.name = new_name
    if body.color is not None:
        tag.color = body.color
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return TagPublic.model_validate(tag)


@router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(
    tag_id: int,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    tag = db.query(models.Tag).filter(models.Tag.id == tag_id).first()
    if tag is None or not _tag_belongs(current.id, tag):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Тег не найден")
    db.delete(tag)
    db.commit()
    return None
