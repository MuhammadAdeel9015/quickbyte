import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:login_application1/rider_api_service.dart';
import 'package:login_application1/rider_dashboard.dart';

class _MemoryTokenStore implements SessionTokenStore {
  @override
  Future<String?> readToken() async => 'saved.jwt';

  @override
  Future<void> writeToken(String token) async {}

  @override
  Future<void> clearToken() async {}
}

http.Response _jsonResponse(Object data) =>
    http.Response(jsonEncode({'data': data}), 200);

void main() {
  testWidgets('assigned orders appear on the automatic Rider refresh', (
    WidgetTester tester,
  ) async {
    var includeAssignedOrder = false;
    final service = RiderApiService(
      baseUrl: 'https://api.test/api',
      tokenStore: _MemoryTokenStore(),
      client: MockClient((request) async {
        if (request.url.path.endsWith('/rider/orders/assigned')) {
          return _jsonResponse(
            includeAssignedOrder
                ? [
                    {
                      'id': 'QB-LIVE-1',
                      'customerName': 'Customer One',
                      'customerPhone': '+923001234567',
                      'deliveryAddress': '1 Market Street',
                      'items': [
                        {
                          'name': 'Garden Bowl',
                          'quantity': 1,
                          'unitPrice': 14.5,
                          'lineTotal': 14.5,
                        },
                      ],
                      'subtotal': 14.5,
                      'total': 514.5,
                      'status': 'Assigned',
                      'createdAt': '2026-12-08T10:00:00.000Z',
                      'updatedAt': '2026-12-08T10:00:00.000Z',
                    },
                  ]
                : [],
          );
        }
        if (request.url.path.endsWith('/rider/orders/history')) {
          return _jsonResponse([]);
        }
        if (request.url.path.endsWith('/rider/earnings')) {
          return _jsonResponse({
            'today': {'earnings': 0},
            'week': {'earnings': 0},
            'month': {'earnings': 0},
            'completedDeliveries': 0,
            'activeDeliveries': includeAssignedOrder ? 1 : 0,
            'cashToCollect': 0,
          });
        }
        return http.Response('', 404);
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: RiderDashboard(
          riderName: 'Rider One',
          riderEmail: 'rider@example.com',
          riderPhone: '+923001234567',
          apiService: service,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('No new incoming orders'), findsOneWidget);

    includeAssignedOrder = true;
    await tester.pump(const Duration(seconds: 20));
    await tester.pumpAndSettle();

    expect(find.text('Order #QB-LIVE-1'), findsOneWidget);
  });
}
