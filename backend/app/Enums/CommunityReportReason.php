<?php

namespace App\Enums;

enum CommunityReportReason: string
{
    case Spam = 'spam';
    case Harassment = 'harassment';
    case HateSpeech = 'hate_speech';
    case MisleadingInfo = 'misleading_info';
    case InappropriateContent = 'inappropriate_content';
    case Other = 'other';
}
