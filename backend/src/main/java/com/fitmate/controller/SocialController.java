package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.SocialService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1")
public class SocialController {
  private final SocialService s;
  SocialController(SocialService s) { this.s = s; }
  private static Long uid(Authentication a) { return Long.valueOf(a.getName()); }
  @GetMapping("/users/privacy") Privacy privacy(Authentication a) { return s.privacy(uid(a)); }
  @PutMapping("/users/privacy") Privacy setPrivacy(Authentication a, @RequestBody Privacy p) { return s.setPrivacy(uid(a), p); }
  @GetMapping("/streaks/partner") PartnerStreak partner(Authentication a) { return s.partnerStreak(uid(a)); }
  @GetMapping("/achievements/me") List<AchievementView> achievements(Authentication a) { return s.achievements(uid(a)); }
  @GetMapping("/notifications") List<Notice> notices(Authentication a) { return s.notices(uid(a)); }
  @PostMapping("/notifications/read") List<Notice> read(Authentication a) { return s.markRead(uid(a)); }
  @GetMapping("/rewards/gift-history") List<GiftView> gifts(Authentication a) { return s.gifts(uid(a)); }
  @PostMapping("/rewards/gifts") List<GiftView> send(Authentication a, @Valid @RequestBody GiftReq r) { return s.sendGift(uid(a), r); }
  @PostMapping("/rewards/gifts/{id}/received") List<GiftView> received(Authentication a, @PathVariable Long id) { return s.markReceived(uid(a), id); }
  @GetMapping("/challenges") List<ChallengeView> challenges(Authentication a) { return s.challenges(uid(a)); }
  @PostMapping("/challenges") List<ChallengeView> create(Authentication a, @Valid @RequestBody ChallengeReq r) { return s.createChallenge(uid(a), r); }
  @PostMapping("/challenges/{id}/join") List<ChallengeView> join(Authentication a, @PathVariable Long id) { return s.join(uid(a), id); }
}
