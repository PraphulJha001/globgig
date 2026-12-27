from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class OppType(str, Enum):
    course = "course"
    workshop = "workshop"
    internship = "internship"
    contest = "contest"


class Opportunity(BaseModel):
    id: int
    title: str
    type: OppType
    organization: str
    country: str
    city: str
    lat: float
    lng: float
    summary: str
    deadline: Optional[str] = None
    url: str
    field: Optional[str] = None
    branches: List[str] = Field(default_factory=list)
    interests: List[str] = Field(default_factory=list)
    trust: Optional[int] = None
    community: bool = False
