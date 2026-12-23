import 'package:flutter/material.dart';

/// Color palette based on furniture store brand #B4532A (warm wood tone)
class AppColors {
  // Primary brand color
  static const Color primaryBrown = Color(0xFFB4532A);
  static const Color primaryBrownDark = Color(0xFF8C4222);
  static const Color primaryBrownLight = Color(0xFFD47B54);
  static const Color success = Color(0xFF4CAF50);
  static const Color warning = Color(0xFFFFC107);

  // Material 3 color scheme derived from brand
  static ColorScheme get colorScheme => ColorScheme(
        brightness: Brightness.light,
        primary: primaryBrown,
        onPrimary: Colors.white,
        primaryContainer: Color(0xFFF5E8E0),
        onPrimaryContainer: primaryBrown,
        secondary: Color(0xFF6B4B3A),
        onSecondary: Colors.white,
        secondaryContainer: Color(0xFFE8E0D8),
        onSecondaryContainer: Color(0xFF3E2F25),
        tertiary: Color(0xFFD47B54),
        onTertiary: Colors.white,
        tertiaryContainer: Color(0xFFF0E0D0),
        onTertiaryContainer: primaryBrown,
        error: Color(0xFFCF6679),
        onError: Colors.white,
        errorContainer: Color(0xFFFDEDF0),
        onErrorContainer: Color(0xFF933A50),
        background: Color(0xFFFEF6F0),
        onBackground: Color(0xFF212121),
        surface: Color(0xFFFFFBFF),
        onSurface: Color(0xFF212121),
        surfaceVariant: Color(0xFFE8DCD4),
        onSurfaceVariant: Color(0xFF525252),
        outline: Color(0xFF7E7E7E),
        outlineVariant: Color(0xFFB0B0B0),
        shadow: Color(0xFF000000),
      );

  // Dark color scheme
  static ColorScheme get darkColorScheme => ColorScheme(
        brightness: Brightness.dark,
        primary: primaryBrown,
        onPrimary: Colors.white,
        primaryContainer: Color(0xFF4A301E),
        onPrimaryContainer: Color(0xFFD47B54),
        secondary: Color(0xFFB8A99E),
        onSecondary: Color(0xFF3E2F25),
        secondaryContainer: Color(0xFF4A3B31),
        onSecondaryContainer: Colors.white,
        tertiary: Color(0xFFE49A91),
        onTertiary: primaryBrown,
        tertiaryContainer: Color(0xFF5D2F21),
        onTertiaryContainer: Color(0xFFF5E0D5),
        error: Color(0xFFD94A65),
        onError: Colors.white,
        errorContainer: Color(0xFF4F2335),
        onErrorContainer: Colors.white,
        background: Color(0xFF1E1E1E),
        onBackground: Color(0xFFE0E0E0),
        surface: Color(0xFF1E1E1E),
        onSurface: Color(0xFFE0E0E0),
        surfaceVariant: Color(0xFF3A3A3A),
        onSurfaceVariant: Color(0xFFB0B0B0),
        outline: Color(0xFF7E7E7E),
        outlineVariant: Color(0xFF5A5A5A),
        shadow: Color(0xFF000000),
      );
}

/// Text themes
class AppTexts {
  static const TextTheme lightTextTheme = TextTheme(
    displayLarge: TextStyle(
      fontSize: 57,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFF212121),
    ),
    displayMedium: TextStyle(
      fontSize: 45,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFF212121),
    ),
    displaySmall: TextStyle(
      fontSize: 36,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFF212121),
    ),
    headlineLarge: TextStyle(
      fontSize: 32,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFF212121),
    ),
    headlineMedium: TextStyle(
      fontSize: 28,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.25,
      color: Color(0xFF212121),
    ),
    headlineSmall: TextStyle(
      fontSize: 24,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.25,
      color: Color(0xFF212121),
    ),
    titleLarge: TextStyle(
      fontSize: 22,
      fontWeight: FontWeight.w500,
      letterSpacing: -0.1,
      color: Color(0xFF212121),
    ),
    titleMedium: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.w500,
      letterSpacing: 0.1,
      color: Color(0xFF212121),
    ),
    titleSmall: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w500,
      letterSpacing: 0.1,
      color: Color(0xFF212121),
    ),
    bodyLarge: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF212121),
    ),
    bodyMedium: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.25,
      color: Color(0xFF212121),
    ),
    bodySmall: TextStyle(
      fontSize: 12,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.4,
      color: Color(0xFF525252),
    ),
    labelLarge: TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF212121),
    ),
    labelMedium: TextStyle(
      fontSize: 11,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF757575),
    ),
    labelSmall: TextStyle(
      fontSize: 10,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.7,
      color: Color(0xFF9E9E9E),
    ),
    headline6: TextStyle(
      fontSize: 18,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.3,
      color: Color(0xFF212121),
    ),
    subtitle1: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF212121),
    ),
    subtitle2: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.25,
      color: Color(0xFF212121),
    ),
    button: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w500,
      letterSpacing: 0.5,
      color: Colors.white,
    ),
    caption: TextStyle(
      fontSize: 12,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF757575),
    ),
    overline: TextStyle(
      fontSize: 10,
      fontWeight: FontWeight.normal,
      letterSpacing: 1.5,
      color: Color(0xFF9E9E9E),
    ),
  );

  static const TextTheme darkTextTheme = TextTheme(
    displayLarge: TextStyle(
      fontSize: 57,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFFE0E0E0),
    ),
    displayMedium: TextStyle(
      fontSize: 45,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFFE0E0E0),
    ),
    displaySmall: TextStyle(
      fontSize: 36,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFFE0E0E0),
    ),
    headlineLarge: TextStyle(
      fontSize: 32,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.5,
      color: Color(0xFFE0E0E0),
    ),
    headlineMedium: TextStyle(
      fontSize: 28,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.25,
      color: Color(0xFFE0E0E0),
    ),
    headlineSmall: TextStyle(
      fontSize: 24,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.25,
      color: Color(0xFFE0E0E0),
    ),
    titleLarge: TextStyle(
      fontSize: 22,
      fontWeight: FontWeight.w500,
      letterSpacing: -0.1,
      color: Color(0xFFE0E0E0),
    ),
    titleMedium: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.w500,
      letterSpacing: 0.1,
      color: Color(0xFFE0E0E0),
    ),
    titleSmall: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w500,
      letterSpacing: 0.1,
      color: Color(0xFFE0E0E0),
    ),
    bodyLarge: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFFE0E0E0),
    ),
    bodyMedium: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.25,
      color: Color(0xFFE0E0E0),
    ),
    bodySmall: TextStyle(
      fontSize: 12,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.4,
      color: Color(0xFFB0B0B0),
    ),
    labelLarge: TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFFE0E0E0),
    ),
    labelMedium: TextStyle(
      fontSize: 11,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF9E9E9E),
    ),
    labelSmall: TextStyle(
      fontSize: 10,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.7,
      color: Color(0xFFA0A0A0),
    ),
    headline6: TextStyle(
      fontSize: 18,
      fontWeight: FontWeight.w400,
      letterSpacing: -0.3,
      color: Color(0xFFE0E0E0),
    ),
    subtitle1: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFFE0E0E0),
    ),
    subtitle2: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.25,
      color: Color(0xFFE0E0E0),
    ),
    button: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w500,
      letterSpacing: 0.5,
      color: Colors.white,
    ),
    caption: TextStyle(
      fontSize: 12,
      fontWeight: FontWeight.normal,
      letterSpacing: 0.5,
      color: Color(0xFF9E9E9E),
    ),
    overline: TextStyle(
      fontSize: 10,
      fontWeight: FontWeight.normal,
      letterSpacing: 1.5,
      color: Color(0xFF9E9E9E),
    ),
  );
}

/// Dimensions and spacing
class AppSpacing {
  static const double padding16 = 16.0;
  static const double padding12 = 12.0;
  static const double padding8 = 8.0;
  static const double padding6 = 6.0;
  static const double padding4 = 4.0;
  static const double padding2 = 2.0;

  static const double margin16 = 16.0;
  static const double margin12 = 12.0;
  static const double margin8 = 8.0;
  static const double margin6 = 6.0;
  static const double margin4 = 4.0;

  static const double borderRadius8 = 8.0;
  static const double borderRadius12 = 12.0;
  static const double borderRadius16 = 16.0;

  static const double elevation1 = 1.0;
  static const double elevation2 = 2.0;
  static const double elevation4 = 4.0;
  static const double elevation8 = 8.0;
}

/// Common decorative elements
class AppDecoration {
  // Box decorations with consistent styling
  static BoxDecoration cardDecoration(BuildContext context, {double elevation = 1}) => BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(AppSpacing.borderRadius8),
        boxShadow: [
          BoxShadow(
            color: AppColors.shadow.withOpacity(0.05),
            spreadRadius: 1,
            blurRadius: elevation * 4,
            offset: const Offset(0, 2),
          ),
        ],
      );

  static BoxDecoration elevatedCard({double elevation = 2}) => BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
        boxShadow: [
          BoxShadow(
            color: AppColors.shadow.withOpacity(0.15),
            spreadRadius: 1,
            blurRadius: elevation * 4,
            offset: const Offset(0, 4),
          ),
        ],
      );

  static BoxDecoration elevatedCardDark({double elevation = 2}) => BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
        boxShadow: [
          BoxShadow(
            color: AppColors.shadow.withOpacity(0.3),
            spreadRadius: 1,
            blurRadius: elevation * 4,
            offset: const Offset(0, 4),
          ),
        ],
      );
}

/// Common buttons style
class AppButtons {
  static OutlinedButtonStyleData outlinedButtonStyle = OutlinedButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.padding12, vertical: AppSpacing.padding8),
        foregroundColor: AppColors.primaryBrown,
        side: BorderSide(color: AppColors.primaryBrown, width: 1.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppSpacing.borderRadius8)),
      );

  static ButtonStyle filledButtonStyle = ElevatedButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.padding16, vertical: AppSpacing.padding12),
        foregroundColor: Colors.white,
        backgroundColor: AppColors.primaryBrown,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppSpacing.borderRadius8)),
      );

  static ButtonStyle filledButtonStyleDark = ElevatedButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.padding16, vertical: AppSpacing.padding12),
        foregroundColor: Colors.white,
        backgroundColor: AppColors.primaryBrown,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppSpacing.borderRadius8)),
      );

  static ButtonStyle outlinedButtonStyleDark = OutlinedButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.padding12, vertical: AppSpacing.padding8),
        foregroundColor: AppColors.primaryBrownLight,
        side: BorderSide(color: AppColors.primaryBrownLight, width: 1.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppSpacing.borderRadius8)),
      );
}

/// Common icons and their colors
class AppIcons {
  static IconThemeData lightIconTheme = IconThemeData(
    size: 24,
    color: AppColors.primaryBrown,
  );

  static IconThemeData darkIconTheme = IconThemeData(
    size: 24,
    color: AppColors.primaryBrownLight,
  );
}