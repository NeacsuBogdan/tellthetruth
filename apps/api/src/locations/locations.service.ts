import { Injectable } from '@nestjs/common';

export interface LocationListItem {
  id: string;
  publicId: string;
  name: string;
  status: 'PENDING' | 'ACTIVE' | 'HIDDEN';
}

@Injectable()
export class LocationsService {
  list(): LocationListItem[] {
    return [];
  }
}
