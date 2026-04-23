from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.deps import get_current_user
from app.schemas import NoteCreate, NotePublic, NoteUpdate

router = APIRouter(prefix="/notes", tags=["notes"])


def _note_to_public(note: models.Note) -> NotePublic:
    return NotePublic(
        id=note.id,
        user_id=note.user_id,
        title=note.title,
        content=note.content or "",
        color=note.color or "#2196F3",
        is_pinned=bool(note.is_pinned),
        is_archived=bool(note.is_archived),
        is_deleted=bool(note.is_deleted),
        deleted_at=note.deleted_at,
        created_at=note.created_at,
        updated_at=note.updated_at,
        tag_ids=[t.id for t in note.tags],
    )


def _load_tags_for_user(db: Session, user_id: int, tag_ids: list[int]) -> list[models.Tag]:
    tag_ids = list(dict.fromkeys(tag_ids))
    if not tag_ids:
        return []
    tags = db.query(models.Tag).filter(models.Tag.user_id == user_id, models.Tag.id.in_(tag_ids)).all()
    if len(tags) != len(tag_ids):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Указаны несуществующие теги")
    return tags


@router.get("", response_model=list[NotePublic])
def list_notes(
    include_deleted: bool = False,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    q = db.query(models.Note).filter(models.Note.user_id == current.id)
    if not include_deleted:
        q = q.filter(models.Note.is_deleted.is_(False))
    notes = q.order_by(models.Note.updated_at.desc()).all()
    return [_note_to_public(n) for n in notes]


@router.post("", response_model=NotePublic, status_code=status.HTTP_201_CREATED)
def create_note(
    body: NoteCreate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    now = datetime.utcnow()
    note = models.Note(
        user_id=current.id,
        title=body.title.strip(),
        content=body.content or "",
        color=body.color,
        created_at=now,
        updated_at=now,
    )
    tags = _load_tags_for_user(db, current.id, body.tag_ids)
    note.tags = tags
    db.add(note)
    db.commit()
    db.refresh(note)
    return _note_to_public(note)


@router.get("/{note_id}", response_model=NotePublic)
def get_note(
    note_id: int,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    note = db.query(models.Note).filter(models.Note.id == note_id, models.Note.user_id == current.id).first()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заметка не найдена")
    return _note_to_public(note)


@router.patch("/{note_id}", response_model=NotePublic)
def update_note(
    note_id: int,
    body: NoteUpdate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    note = db.query(models.Note).filter(models.Note.id == note_id, models.Note.user_id == current.id).first()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заметка не найдена")
    if body.title is not None:
        note.title = body.title.strip()
    if body.content is not None:
        note.content = body.content
    if body.color is not None:
        note.color = body.color
    if body.is_pinned is not None:
        note.is_pinned = body.is_pinned
    if body.is_archived is not None:
        note.is_archived = body.is_archived
    if body.tag_ids is not None:
        note.tags = _load_tags_for_user(db, current.id, body.tag_ids)
    note.updated_at = datetime.utcnow()
    db.add(note)
    db.commit()
    db.refresh(note)
    return _note_to_public(note)


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: int,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    note = db.query(models.Note).filter(models.Note.id == note_id, models.Note.user_id == current.id).first()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заметка не найдена")
    now = datetime.utcnow()
    note.is_deleted = True
    note.deleted_at = now
    note.updated_at = now
    db.add(note)
    db.commit()
    return None
