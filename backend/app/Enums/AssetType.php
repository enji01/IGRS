<?php

namespace App\Enums;

enum AssetType: string
{
    case Cover = 'cover';
    case Screenshot = 'screenshot';
    case GameplayVideo = 'gameplay_video';
    case StoryVideo = 'story_video';
    case Trailer = 'trailer';
    case Document = 'document';
    case Audio = 'audio';
}
