import { Component } from '@angular/core';
import { RequestDetail } from './request-detail/request-detail';
import { RequestList } from './request-list/request-list';

@Component({
  imports: [RequestDetail, RequestList],
  selector: 'app-requests',
  styleUrl: './requests.scss',
  templateUrl: './requests.html',
})
export class Requests {}
