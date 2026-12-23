import 'package:flutter/material.dart';
import 'package:muebleria_mobil/design_system.dart';

class Login extends StatefulWidget {
  const Login({super.key});
  @override
  State<Login> createState() => _LoginState();
}

class _LoginState extends State<Login> {
  final userController = TextEditingController();
  final passwordController = TextEditingController();
  bool _isLoading = false;

  Future<void> _login() async {
    if (userController.text.trim().isEmpty || passwordController.text.trim().isEmpty) {
      _showError('Por favor completa todos los campos');
      return;
    }

    setState(() => _isLoading = true);
    try {
      final result = await api('/login', body: {
        'username': userController.text.trim(),
        'password': passwordController.text,
      });
      await Session.save(result);
      if (mounted) Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => const Home()));
    } catch (e) {
      _showError(e is Exception ? e.message : 'Error desconocido');
    }
    setState(() => _isLoading = false);
  }

  void _showError(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: AppColors.error,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppSpacing.borderRadius8)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(AppSpacing.padding24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Brand icon/logo
                Icon(
                  Icons.bed,
                  size: 80,
                  color: AppColors.primaryBrown,
                  semanticLabel: 'Mueblería',
                ),
                const SizedBox(height: AppSpacing.padding32),

                // App name
                Text(
                  'Mueblería',
                  style: Theme.of(context).textTheme.displayMedium?.copyWith(
                        color: AppColors.primaryBrown,
                        fontWeight: FontWeight.w300,
                      ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: AppSpacing.padding8),

                // Description
                Text(
                  'Sistema de gestión de muebleria',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: AppColors.outline,
                      ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: AppSpacing.padding32),

                // Login form
                Card(
                  elevation: AppSpacing.elevation1,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.padding24),
                    child: Column(
                      children: [
                        _buildTextField(
                          controller: userController,
                          label: 'Usuario',
                          hint: 'Ingresa tu usuario',
                          icon: Icons.person_outline,
                        ),
                        const SizedBox(height: AppSpacing.padding16),
                        _buildTextField(
                          controller: passwordController,
                          label: 'Contraseña',
                          hint: 'Ingresa tu contraseña',
                          icon: Icons.lock_outline,
                          obscureText: true,
                        ),
                        const SizedBox(height: AppSpacing.padding24),
                        _isLoading
                            ? const CircularProgressIndicator()
                            : FilledButton(
                                onPressed: _login,
                                child: const Text('Entrar al sistema'),
                              ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );

  Widget _buildTextField({
    required TextEditingController controller,
    required String label,
    required String hint,
    required IconData icon,
    bool obscureText = false,
  }) {
    return TextField(
      controller: controller,
      obscureText: obscureText,
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        prefixIcon: Icon(icon, color: AppColors.outline),
        filled: true,
        fillColor: AppColors.primaryContainer.withOpacity(0.1),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.borderRadius8),
          borderSide: BorderSide(color: AppColors.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.borderRadius8),
          borderSide: BorderSide(color: AppColors.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.borderRadius8),
          borderSide: const BorderSide(color: AppColors.primaryBrown, width: 2),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.padding12,
          vertical: AppSpacing.padding14,
        ),
      ),
    );
  }
}