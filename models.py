from enum import Enum
from typing import Optional
from pydantic import BaseModel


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
    deadline: Optional[str] = None  # "YYYY-MM-DD" or None if unknown
    url: str