from datetime import date
from pydantic import BaseModel, ConfigDict


class ObservationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    location_id: int
    obs_date: date
    source: str
    precip_mm: float | None
    temp_max_c: float | None
    temp_min_c: float | None


class MonthlySummaryRead(BaseModel):
    month: date
    rain_mm: float | None
    rainy_days: int