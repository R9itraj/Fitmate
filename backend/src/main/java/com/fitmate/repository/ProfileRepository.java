package com.fitmate.repository;
import com.fitmate.entity.UserProfile;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ProfileRepository extends JpaRepository<UserProfile, Long> {}
